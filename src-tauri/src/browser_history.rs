use crate::database::Database;
use rusqlite::{params, Connection, Result};

fn prepare(c: &Connection) -> Result<()> {
    c.execute_batch(
        "CREATE TABLE IF NOT EXISTS browser_sends (
        peer TEXT NOT NULL, browser TEXT NOT NULL, send_id TEXT NOT NULL,
        source TEXT NOT NULL, name TEXT NOT NULL,
        sent INTEGER NOT NULL DEFAULT (unixepoch()), UNIQUE(peer,send_id)
    ); CREATE INDEX IF NOT EXISTS browser_sends_recent ON browser_sends(peer,sent DESC);",
    )
}

pub fn record(
    c: &Connection,
    peer: &str,
    browser: &str,
    id: &str,
    raw: &str,
    file: Option<&str>,
) -> Result<()> {
    prepare(c)?;
    let url = reqwest::Url::parse(raw).ok();
    let source = url.as_ref().and_then(|u| u.host_str()).unwrap_or("Link");
    let name = file
        .and_then(|f| f.rsplit(['/', '\\']).next())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            url.as_ref()?
                .path_segments()?
                .next_back()
                .filter(|s| !s.is_empty())
        })
        .unwrap_or(source)
        .split(['?', '#'])
        .next()
        .unwrap_or(source)
        .chars()
        .take(240)
        .collect::<String>();
    c.execute(
        "INSERT INTO browser_sends(peer,browser,send_id,source,name) VALUES(?,?,?,?,?)
        ON CONFLICT(peer,send_id) DO NOTHING",
        params![peer, browser, id, source, name],
    )?;
    Ok(())
}

fn read(c: &Connection) -> Result<Vec<serde_json::Value>> {
    prepare(c)?;
    let mut query = c.prepare(
        "SELECT peer,browser,source,name,sent,total FROM (
        SELECT *,rowid AS seq, COUNT(*) OVER(PARTITION BY peer) AS total,
        ROW_NUMBER() OVER(PARTITION BY peer ORDER BY sent DESC,rowid DESC) AS n
        FROM browser_sends) WHERE n<=100 ORDER BY sent DESC,seq DESC",
    )?;
    let rows = query.query_map([], |r| {
        Ok(serde_json::json!({
            "peer":r.get::<_,String>(0)?, "browser":r.get::<_,String>(1)?,
            "source":r.get::<_,String>(2)?, "name":r.get::<_,String>(3)?,
            "sent":r.get::<_,i64>(4)?, "total":r.get::<_,i64>(5)?
        }))
    })?;
    rows.collect()
}

#[tauri::command]
pub async fn browser_send_history(
    db: tauri::State<'_, Database>,
) -> Result<Vec<serde_json::Value>, String> {
    let db = db.inner().clone();
    tokio::task::spawn_blocking(move || read(&db.connect()?).map_err(|e| e.to_string()))
        .await
        .map_err(|e| e.to_string())?
}

#[test]
fn separates_profiles_and_counts_only_distinct_sends() {
    let c = Connection::open_in_memory().unwrap();
    assert!(read(&c).unwrap().is_empty());
    for (peer, id) in [("a", "1"), ("a", "1"), ("a", "2"), ("b", "1")] {
        record(
            &c,
            peer,
            "Brave",
            id,
            "https://example.org/file?secret=1",
            Some(r"C:\private\file.zip"),
        )
        .unwrap();
    }
    let rows = read(&c).unwrap();
    assert_eq!(rows.len(), 3);
    assert_eq!(rows[0]["total"], 1);
    assert_eq!(rows[1]["total"], 2);
    assert!(!format!("{rows:?}").contains("secret"));
    assert_eq!(rows[1]["name"], "file.zip");
}
