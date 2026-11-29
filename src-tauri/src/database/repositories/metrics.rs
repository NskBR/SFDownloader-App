use rusqlite::{params, Connection, Result};
use serde::{Deserialize, Serialize};

const TOTAL_BYTES: &str = "total_bytes";
const COMPLETED_BYTES: &str = "completed_bytes";
const CANCELLED_BYTES: &str = "cancelled_bytes";
const FAILED_BYTES: &str = "failed_bytes";
const EXTRACTED_BYTES: &str = "extracted_bytes";
const SSD_WRITTEN_BYTES: &str = "ssd_written_bytes";
const COMPLETED_COUNT: &str = "completed_count";
const SPEED_MEASURED_BYTES: &str = "speed_measured_bytes";
const TOTAL_DURATION_MS: &str = "total_duration_ms";

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase")]
pub struct MetricsSnapshot {
    #[serde(default)]
    pub speed_measured_bytes: Option<i64>,
    pub total_bytes: i64,
    pub completed_bytes: i64,
    pub cancelled_bytes: i64,
    pub failed_bytes: i64,
    pub extracted_bytes: i64,
    pub ssd_written_bytes: i64,
    pub completed_count: i64,
    pub total_duration_ms: i64,
}

fn increment(connection: &Connection, key: &str, amount: i64) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    connection.execute(
        "INSERT INTO metrics(key,value) VALUES(?1,?2)
         ON CONFLICT(key) DO UPDATE SET value = value + ?2",
        params![key, amount],
    )?;
    Ok(())
}

fn ensure_speed_counter(connection:&Connection)->Result<()> {
    connection.execute("INSERT OR IGNORE INTO metrics(key,value) VALUES('speed_measured_bytes',CASE WHEN COALESCE((SELECT value FROM metrics WHERE key='total_duration_ms'),0)>0 THEN COALESCE((SELECT value FROM metrics WHERE key='completed_bytes'),0) ELSE 0 END)",[])?;
    Ok(())
}

pub fn record(
    connection: &Connection,
    network_bytes: i64,
    disk_written_bytes: i64,
    extracted_bytes: i64,
    status: &str,
    duration_ms: i64,
) -> Result<()> {
    ensure_speed_counter(connection)?;
    let network = network_bytes.max(0);
    let written = disk_written_bytes.max(0);
    let extracted = extracted_bytes.max(0);
    let duration = duration_ms.max(0);
    increment(connection, TOTAL_BYTES, network)?;
    increment(connection, SSD_WRITTEN_BYTES, written)?;
    increment(connection, EXTRACTED_BYTES, extracted)?;
    match status {
        "completed" => {
            increment(connection, COMPLETED_BYTES, network)?;
            if duration>0 {increment(connection,SPEED_MEASURED_BYTES,network)?;}
            increment(connection, COMPLETED_COUNT, 1)?;
            increment(connection, TOTAL_DURATION_MS, duration)?;
        }
        "cancelled" => increment(connection, CANCELLED_BYTES, network)?,
        "failed" => increment(connection, FAILED_BYTES, network)?,
        _ => {}
    }
    Ok(())
}

// Per-task high-water marks prevent verification, polling and resume from counting
// the same torrent payload twice. Stored in metrics so reset/import stays coherent.
fn value(connection: &Connection, key: &str) -> Result<i64> {
    use rusqlite::OptionalExtension;
    Ok(connection.query_row("SELECT value FROM metrics WHERE key=?1",params![key],|row|row.get(0)).optional()?.unwrap_or(0))
}
fn set_value(connection:&Connection,key:&str,amount:i64)->Result<()> {
    if value(connection,key)?!=amount {
        connection.execute("INSERT INTO metrics(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",params![key,amount])?;
    }
    Ok(())
}
fn torrent_progress(connection:&Connection,id:&str,downloaded:i64,status:&str,active_ms:i64)->Result<()> {
    ensure_speed_counter(connection)?;
    let prefix=format!("torrent:{id}:");
    let baseline=value(connection,&format!("torrent_baseline:{id}"))?;
    let bytes=downloaded.max(0).saturating_sub(baseline).max(0).max(value(connection,&format!("{prefix}bytes"))?);
    let previous=value(connection,&format!("{prefix}bytes"))?;
    increment(connection,TOTAL_BYTES,bytes-previous)?;
    increment(connection,SSD_WRITTEN_BYTES,bytes-previous)?;
    set_value(connection,&format!("{prefix}bytes"),bytes)?;
    let elapsed=value(connection,&format!("{prefix}elapsed"))?.saturating_add(active_ms.max(0));
    set_value(connection,&format!("{prefix}elapsed"),elapsed)?;
    for (suffix,global,current) in [
        ("completed",COMPLETED_BYTES,if status=="completed"{bytes}else{0}),
        ("failed",FAILED_BYTES,if status=="failed"{bytes}else{0}),
        ("cancelled",CANCELLED_BYTES,if status=="cancelled"{bytes}else{0}),
        ("count",COMPLETED_COUNT,if status=="completed"&&(bytes>0||baseline==0){1}else{0}),
        ("duration",TOTAL_DURATION_MS,if status=="completed"{elapsed}else{0}),
        ("speed_bytes",SPEED_MEASURED_BYTES,if status=="completed"&&elapsed>0{bytes}else{0}),
    ] {
        let key=format!("{prefix}{suffix}");let old=value(connection,&key)?;
        increment(connection,global,current-old)?;set_value(connection,&key,current)?;
    }
    Ok(())
}
pub fn record_torrent_progress(connection:&Connection,id:&str,downloaded:i64,status:&str,active_ms:i64)->Result<()> {
    let transaction=rusqlite::Transaction::new_unchecked(connection,rusqlite::TransactionBehavior::Immediate)?;
    torrent_progress(&transaction,id,downloaded,status,active_ms)?;
    transaction.commit()
}
fn reconcile_torrents(connection:&Connection)->Result<()> {
    let transaction=rusqlite::Transaction::new_unchecked(connection,rusqlite::TransactionBehavior::Immediate)?;
    let tasks={let mut query=transaction.prepare("SELECT id,total_downloaded,status FROM download_tasks WHERE download_type='torrent'")?;
        let rows=query.query_map([],|row|Ok((row.get::<_,String>(0)?,row.get::<_,i64>(1)?,row.get::<_,String>(2)?)))?.collect::<Result<Vec<_>>>()?;rows};
    for(id,bytes,status)in tasks{torrent_progress(&transaction,&id,bytes,&status,0)?;}
    transaction.commit()
}

pub fn snapshot(connection: &Connection) -> Result<MetricsSnapshot> {
    reconcile_torrents(connection)?;
    let value = |key: &str| -> i64 {
        connection
            .query_row(
                "SELECT COALESCE(SUM(value),0) FROM metrics WHERE key=?1",
                params![key],
                |row| row.get(0),
            )
            .unwrap_or(0)
    };
    ensure_speed_counter(connection)?;
    Ok(MetricsSnapshot {
        speed_measured_bytes: Some(value(SPEED_MEASURED_BYTES)),
        total_bytes: value(TOTAL_BYTES),
        completed_bytes: value(COMPLETED_BYTES),
        cancelled_bytes: value(CANCELLED_BYTES),
        failed_bytes: value(FAILED_BYTES),
        extracted_bytes: value(EXTRACTED_BYTES),
        ssd_written_bytes: value(SSD_WRITTEN_BYTES),
        completed_count: value(COMPLETED_COUNT),
        total_duration_ms: value(TOTAL_DURATION_MS),
    })
}

pub fn reset(connection: &Connection) -> Result<()> {
    let transaction=rusqlite::Transaction::new_unchecked(connection,rusqlite::TransactionBehavior::Immediate)?;
    transaction.execute("DELETE FROM metrics", [])?;
    transaction.execute("INSERT INTO metrics(key,value) SELECT 'torrent_baseline:'||id,MAX(total_downloaded,0) FROM download_tasks WHERE download_type='torrent'",[])?;
    transaction.commit()
}

pub fn replace(connection: &Connection, snapshot: &MetricsSnapshot) -> Result<()> {
    reset(connection)?;
    let insert = |key: &str, value: i64| -> Result<()> {
        if value != 0 {
            connection.execute(
                "INSERT INTO metrics(key,value) VALUES(?1,?2)",
                params![key, value],
            )?;
        }
        Ok(())
    };
    connection.execute("INSERT INTO metrics(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value",params![SPEED_MEASURED_BYTES,snapshot.speed_measured_bytes.unwrap_or(if snapshot.total_duration_ms>0{snapshot.completed_bytes}else{0})])?;
    insert(TOTAL_BYTES, snapshot.total_bytes)?;
    insert(COMPLETED_BYTES, snapshot.completed_bytes)?;
    insert(CANCELLED_BYTES, snapshot.cancelled_bytes)?;
    insert(FAILED_BYTES, snapshot.failed_bytes)?;
    insert(EXTRACTED_BYTES, snapshot.extracted_bytes)?;
    insert(SSD_WRITTEN_BYTES, snapshot.ssd_written_bytes)?;
    insert(COMPLETED_COUNT, snapshot.completed_count)?;
    insert(TOTAL_DURATION_MS, snapshot.total_duration_ms)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migrations;

    #[test]
    fn accumulates_and_resets_counters() {
        let mut connection = Connection::open_in_memory().unwrap();
        migrations::run(&mut connection).unwrap();
        record(&connection, 1000, 1100, 100, "completed", 2000).unwrap();
        record(&connection, 500, 500, 0, "cancelled", 0).unwrap();
        record(&connection, 250, 250, 0, "failed", 0).unwrap();
        let snapshot = snapshot(&connection).unwrap();
        assert_eq!(snapshot.total_bytes, 1750);
        assert_eq!(snapshot.completed_bytes, 1000);
        assert_eq!(snapshot.cancelled_bytes, 500);
        assert_eq!(snapshot.failed_bytes, 250);
        assert_eq!(snapshot.extracted_bytes, 100);
        assert_eq!(snapshot.ssd_written_bytes, 1850);
        assert_eq!(snapshot.completed_count, 1);
        assert_eq!(snapshot.total_duration_ms, 2000);
        reset(&connection).unwrap();
        let cleared = crate::database::repositories::metrics::snapshot(&connection).unwrap();
        assert_eq!(cleared.total_bytes, 0);
        assert_eq!(cleared.completed_count, 0);
    }
}

#[cfg(test)]
mod torrent_tests {
 use super::*;
 use crate::database::{migrations,repositories::downloads,models::CreateDownloadInput};
 fn setup()->(Connection,String){
  let mut c=Connection::open_in_memory().unwrap();migrations::run(&mut c).unwrap();
  let input:CreateDownloadInput=serde_json::from_value(serde_json::json!({"fileName":"game.torrent","fileSize":1000,"originalUrl":"magnet:?xt=urn:btih:test","currentUrl":"magnet:?xt=urn:btih:test","savePath":"C:/Downloads","tempPath":"C:/Downloads/game","finalPath":"C:/Downloads/game","supportsRange":false,"deleteArchiveAfterExtract":false,"downloadType":"torrent","maxConnections":1,"speedLimitDownload":0,"priority":1})).unwrap();
  let t=downloads::create(&c,input).unwrap();(c,t.id)
 }
 #[test]
 fn active_torrent_and_completed_history_are_reconciled_once(){
  let(c,id)=setup();c.execute("UPDATE download_tasks SET total_downloaded=400,status='downloading' WHERE id=?1",params![id]).unwrap();
  assert_eq!(snapshot(&c).unwrap().total_bytes,400);assert_eq!(snapshot(&c).unwrap().total_bytes,400);
  record_torrent_progress(&c,&id,400,"checking_files",0).unwrap();record_torrent_progress(&c,&id,200,"paused",0).unwrap();assert_eq!(snapshot(&c).unwrap().total_bytes,400);
  c.execute("UPDATE download_tasks SET total_downloaded=1000,status='completed' WHERE id=?1",params![id]).unwrap();
  let m=snapshot(&c).unwrap();assert_eq!(m.total_bytes,1000);assert_eq!(m.completed_count,1);assert_eq!(m.completed_bytes,1000);assert_eq!(m.speed_measured_bytes,Some(0));
  assert_eq!(snapshot(&c).unwrap().completed_count,1);
 }
 #[test]
 fn reset_does_not_reintroduce_existing_bytes_and_completion_has_duration(){
  let(c,id)=setup();c.execute("UPDATE download_tasks SET total_downloaded=400,status='downloading' WHERE id=?1",params![id]).unwrap();snapshot(&c).unwrap();reset(&c).unwrap();assert_eq!(snapshot(&c).unwrap().total_bytes,0);
  c.execute("UPDATE download_tasks SET total_downloaded=1000,status='completed' WHERE id=?1",params![id]).unwrap();
  record_torrent_progress(&c,&id,1000,"completed",3000).unwrap();let m=snapshot(&c).unwrap();assert_eq!(m.total_bytes,600);assert_eq!(m.completed_bytes,600);assert_eq!(m.completed_count,1);assert_eq!(m.total_duration_ms,3000);assert_eq!(m.speed_measured_bytes,Some(600));
  reset(&c).unwrap();assert_eq!(snapshot(&c).unwrap().completed_count,0);assert_eq!(snapshot(&c).unwrap().total_bytes,0);
 }
}
