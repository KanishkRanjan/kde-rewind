"""Build a public snapshot from KDE's project registry and Invent GitLab."""
import argparse
import concurrent.futures
import datetime as dt
import gzip
import http.client
import json
from pathlib import Path
import threading
import time

QUERY = """query($start:Time!, $end:Time!, $cursor:String) {
  mergeRequests(first:20, state:merged, sort:MERGED_AT_DESC,
    mergedAfter:$start, mergedBefore:$end, after:$cursor) {
    pageInfo { endCursor hasNextPage }
    nodes {
      iid title mergedAt project { fullPath }
      author { username bot }
      approvedBy { nodes { username bot } }
      diffStatsSummary { additions deletions }
    }
  }
}"""
local = threading.local()
lock = threading.Lock()
next_request = 0

def fetch(host, path, payload=None):
    global next_request
    for attempt in range(7):
        with lock:
            time.sleep(max(0, next_request - time.monotonic()))
            next_request = time.monotonic() + .38
        try:
            if not getattr(local, "conn", None) or local.conn.host != host:
                local.conn = http.client.HTTPSConnection(host, timeout=50)
            local.conn.request("POST" if payload else "GET", path, json.dumps(payload) if payload else None,
                               {"Content-Type":"application/json", "Accept-Encoding":"gzip", "User-Agent":"KDE-Rewind/1.0"})
            response = local.conn.getresponse()
            body = response.read()
            if response.status == 429:
                time.sleep(max(10,int(response.getheader("Retry-After", "60"))))
                continue
            if response.status != 200:
                raise OSError(response.status, body[:160])
            data = json.loads(gzip.decompress(body) if response.getheader("Content-Encoding") == "gzip" else body)
            if isinstance(data, dict) and data.get("errors"):
                raise ValueError(data["errors"][:1])
            return data
        except (OSError, http.client.HTTPException, json.JSONDecodeError) as error:
            local.conn = None
            print("Retry", attempt, error, flush=True)
            time.sleep(2**attempt)
    raise RuntimeError("Could not download " + path)

def collect(interval):
    start, end, cache = interval
    cursor = None
    rows = []
    while True:
        page = cache / f"{start}-{end}-{len(rows):05}.json"
        if page.exists():
            block = json.loads(page.read_text())
        else:
            params = {"start":str(start)+"T00:00:00Z", "end":str(end)+"T23:59:59Z", "cursor":cursor}
            result = fetch("invent.kde.org","/api/graphql",{"query":QUERY,"variables":params})
            block = result["data"]["mergeRequests"]
            if not block["nodes"] and block["pageInfo"]["hasNextPage"]:
                raise ValueError("Empty page")
            page.with_suffix(".tmp").write_text(json.dumps(block))
            page.with_suffix(".tmp").replace(page)
        rows.extend(block["nodes"])
        if not block["pageInfo"]["hasNextPage"] or rows[-1]["mergedAt"][:10] < str(start):
            break
        cursor = block["pageInfo"]["endCursor"]
        if len(rows) % 500 == 0:
            print(start,len(rows),rows[-1]["mergedAt"],flush=True)
    rows = [r for r in rows if str(start) <= r["mergedAt"][:10] <= str(end)]
    # Catch incomplete pagination before replacing a published snapshot.
    query = """query($start:Time!, $end:Time!) {
      mergeRequests(state:merged, sort:MERGED_AT_DESC, mergedAfter:$start, mergedBefore:$end) { count }
    }"""
    variables = {"start":str(start)+"T00:00:00Z", "end":str(end)+"T23:59:59Z"}
    expected = fetch("invent.kde.org","/api/graphql",{"query":query,"variables":variables})["data"]["mergeRequests"]["count"]
    if len(rows) != expected:
        raise ValueError(f"{start} through {end} returned {len(rows)} of {expected} MRs. Retry with a fresh cache.")
    return rows

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("cutoff",type=dt.date.fromisoformat)
    parser.add_argument("--cache",type=Path,required=True,help="Use a fresh directory for each refresh; reuse to resume")
    args = parser.parse_args()
    if args.cutoff.year != 2026 or args.cutoff >= dt.datetime.now(dt.timezone.utc).date():
        parser.error("Choose a completed UTC date in 2026")
    args.cache.mkdir(parents=True,exist_ok=True)
    registry = args.cache / "projects.json"
    if not registry.exists():
        registry.write_text(json.dumps(fetch("projects.kde.org","/api/v1/projects")))
    projects = set(json.loads(registry.read_text()))
    start = dt.date(2026,1,1)
    intervals = []
    while start <= args.cutoff:
        end = min(start + dt.timedelta(days=14),args.cutoff)
        intervals.append((start,end,args.cache))
        start = end + dt.timedelta(days=1)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        rows = [r for batch in pool.map(collect,intervals) for r in batch]
    print("Collected",len(rows))
    publish(rows,projects,args.cutoff)


def human(user):
    if not user or user["bot"]:
        return None
    login = user["username"]
    if login.lower() in {"ghost", "scripty", "xmppprovidersbot", "buildstream-servicing-bot"}:
        return None
    return login


def publish(rows, projects, cutoff):
    # An IID is unique only in its target project. Keep branch backports
    # with their own IID, but never count a repeated page twice.
    unique = {}
    for item in sorted(rows, key=lambda row: (row["mergedAt"],row["project"]["fullPath"],int(row["iid"]))):
        project = item["project"]["fullPath"]
        if project not in projects:
            continue
        iid = int(item["iid"])
        if (project,iid) in unique:
            raise ValueError(f"Duplicate {project}!{iid}")
        author = human(item["author"])
        approvers = {human(user) for user in item["approvedBy"]["nodes"]} - {author,None}
        diff = item["diffStatsSummary"]
        unique[project,iid] = [project,iid,item["title"],item["mergedAt"][:10],author,
                               sorted(approvers),diff["additions"],diff["deletions"]]
    merges = list(unique.values())
    if not merges:
        raise ValueError("No matching KDE merges")
    snapshot = {"cutoff": str(cutoff), "merges": merges}
    path = Path(__file__).with_name("snapshot.js")
    temp = path.with_suffix(".tmp")
    temp.write_text("window.rewindSnapshot = " + json.dumps(snapshot,ensure_ascii=False,separators=(",",":")) + ";\n",encoding="utf8")
    temp.replace(path)
    print(len(merges),"merges in",len(set(m[0] for m in merges)),"projects by",len(set(m[4] for m in merges if m[4])),"authors")


if __name__ == "__main__":
    main()
