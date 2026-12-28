"""Read-only SQL microbenchmark. Prints no names, paths or links."""
import os
import sqlite3
import statistics
import time
from pathlib import Path

path = Path(os.environ["APPDATA"]) / "com.sfdownloader.app" / "sf_downloader.sqlite3"
db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True, timeout=1)
db.execute("pragma query_only=ON")
columns = (Path(__file__).resolve().parents[1] / "src-tauri/src/database/repositories/downloads.rs").read_text(encoding="utf8").split('const COLUMNS: &str = "')[1].split('"')[0]
row = db.execute("SELECT id FROM download_tasks LIMIT 1").fetchone()
print("active", db.execute("SELECT COUNT(*) FROM download_tasks WHERE status IN ('downloading','assembling','checking_files','extracting')").fetchone()[0])
queries = {
    "history": f"SELECT {columns} FROM download_tasks ORDER BY created_at DESC",
    "sidebar": """SELECT lower(coalesce(extension,'')), count(*), sum(CASE WHEN download_type='torrent' OR substr(original_url,1,7)='magnet:' OR lower(extension)='torrent' THEN 1 ELSE 0 END) FROM download_tasks GROUP BY 1""",
    "schedule": f"""SELECT {columns} FROM download_tasks WHERE scheduled_start_at IS NOT NULL OR daily_schedule_start_minute IS NOT NULL OR daily_schedule_end_minute IS NOT NULL OR skip_schedule_once <> 0 ORDER BY created_at DESC""",
    "paths": "SELECT final_path FROM download_tasks ORDER BY created_at DESC",
    "single": f"SELECT {columns} FROM download_tasks WHERE id=?",
}
for label, sql in queries.items():
    times = []
    for _ in range(21):
        start = time.perf_counter()
        result = db.execute(sql, row or ("",)) if label == "single" else db.execute(sql)
        count = len(result.fetchall())
        times.append(1000 * (time.perf_counter()-start))
    print(label, count, "rows", round(statistics.median(times[1:]),3), "ms")
db.close()
