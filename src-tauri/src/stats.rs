//! Reading-time tracking and the study overview shown on the home screen.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::{AppError, AppResult};
use crate::sources::{self, ContinueItem};
use crate::util::{DAY_MS, day_label, local_day};

/// Longest single stretch the reader may report, to keep a stuck timer from skewing stats.
const MAX_SESSION_SECS: u32 = 12 * 60 * 60;

/// A stretch of active reading. The reader re-sends the same `id` as it grows, so a
/// session is written incrementally and survives the app being closed mid-read.
#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SessionInput {
    pub id: String,
    pub source_id: String,
    pub started_at: i64,
    pub ended_at: i64,
    pub duration_secs: u32,
    pub progress_start: Option<f64>,
    pub progress_end: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DayActivity {
    /// Local date, `YYYY-MM-DD`.
    pub day: String,
    pub minutes: u32,
    pub reviews: u32,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct StudyOverview {
    pub minutes_today: u32,
    pub reviews_today: u32,
    pub due_cards: u32,
    /// Consecutive days with any reading or review, including today if active.
    pub streak_days: u32,
    /// Oldest first, ending today.
    pub last_7_days: Vec<DayActivity>,
    pub continue_reading: Vec<ContinueItem>,
}

pub fn log_session(conn: &Connection, input: SessionInput, now: i64) -> AppResult<()> {
    if input.ended_at < input.started_at {
        return Err(AppError::invalid("A session can't end before it starts"));
    }
    let wall_secs = (input.ended_at - input.started_at) / 1000;
    let duration = i64::from(input.duration_secs.min(MAX_SESSION_SECS)).min(wall_secs + 5);
    conn.execute(
        "INSERT INTO reading_sessions
            (id, source_id, started_at, ended_at, duration_secs, progress_start, progress_end, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
         ON CONFLICT (id) DO UPDATE SET
            ended_at = excluded.ended_at,
            duration_secs = excluded.duration_secs,
            progress_end = excluded.progress_end,
            updated_at = excluded.updated_at",
        params![
            input.id,
            input.source_id,
            input.started_at,
            input.ended_at,
            duration,
            input.progress_start,
            input.progress_end,
            now
        ],
    )?;
    Ok(())
}

/// Seconds read per local day since `since_ms`, optionally for one source.
pub fn seconds_by_day(
    conn: &Connection,
    since_ms: i64,
    source_id: Option<&str>,
    utc_offset_minutes: i32,
) -> AppResult<BTreeMap<i64, i64>> {
    let mut stmt = conn.prepare(
        "SELECT started_at, duration_secs FROM reading_sessions
         WHERE started_at >= ?1 AND (?2 IS NULL OR source_id = ?2)",
    )?;
    let mut by_day = BTreeMap::new();
    let rows = stmt.query_map(params![since_ms, source_id], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
    })?;
    for row in rows {
        let (started_at, secs) = row?;
        *by_day
            .entry(local_day(started_at, utc_offset_minutes))
            .or_insert(0) += secs;
    }
    Ok(by_day)
}

fn reviews_by_day(
    conn: &Connection,
    since_ms: i64,
    utc_offset_minutes: i32,
) -> AppResult<BTreeMap<i64, u32>> {
    let mut stmt = conn.prepare("SELECT reviewed_at FROM review_logs WHERE reviewed_at >= ?1")?;
    let mut by_day = BTreeMap::new();
    for ts in stmt.query_map([since_ms], |r| r.get::<_, i64>(0))? {
        *by_day
            .entry(local_day(ts?, utc_offset_minutes))
            .or_insert(0) += 1;
    }
    Ok(by_day)
}

/// Consecutive active days ending today, or ending yesterday if today has no activity
/// yet (a streak shouldn't look broken at breakfast).
pub fn streak(active_days: &BTreeSet<i64>, today: i64) -> u32 {
    let mut day = if active_days.contains(&today) {
        today
    } else {
        today - 1
    };
    let mut count = 0;
    while active_days.contains(&day) {
        count += 1;
        day -= 1;
    }
    count
}

pub fn minutes(secs: i64) -> u32 {
    u32::try_from(secs / 60).unwrap_or(u32::MAX)
}

pub fn overview(
    conn: &Connection,
    library_dir: &Path,
    now: i64,
    utc_offset_minutes: i32,
) -> AppResult<StudyOverview> {
    let today = local_day(now, utc_offset_minutes);
    let since = now - 400 * DAY_MS;
    let reading = seconds_by_day(conn, since, None, utc_offset_minutes)?;
    let reviews = reviews_by_day(conn, since, utc_offset_minutes)?;

    let active: BTreeSet<i64> = reading
        .iter()
        .filter(|(_, secs)| **secs >= 60)
        .map(|(day, _)| *day)
        .chain(reviews.keys().copied())
        .collect();

    let last_7_days = (today - 6..=today)
        .map(|day| DayActivity {
            day: day_label(day),
            minutes: minutes(reading.get(&day).copied().unwrap_or(0)),
            reviews: reviews.get(&day).copied().unwrap_or(0),
        })
        .collect();

    let due_cards: u32 = conn.query_row(
        "SELECT COUNT(*) FROM flashcards f JOIN notebooks n ON n.id = f.notebook_id
         WHERE f.deleted_at IS NULL AND n.deleted_at IS NULL AND f.due <= ?1",
        [now],
        |r| r.get(0),
    )?;

    Ok(StudyOverview {
        minutes_today: minutes(reading.get(&today).copied().unwrap_or(0)),
        reviews_today: reviews.get(&today).copied().unwrap_or(0),
        due_cards,
        streak_days: streak(&active, today),
        last_7_days,
        continue_reading: sources::continue_reading(conn, library_dir, 6)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;
    use crate::library::StoredFile;
    use crate::notebooks::{self, NotebookInput};
    use crate::sources::SourceKind;

    const NOW: i64 = 1_767_268_800_000; // 2026-01-01T12:00:00Z

    #[test]
    fn streak_counts_back_from_today_or_yesterday() {
        let days: BTreeSet<i64> = [10, 11, 12, 14].into();
        assert_eq!(streak(&days, 14), 1);
        assert_eq!(streak(&days, 13), 3);
        assert_eq!(streak(&days, 16), 0);
    }

    #[test]
    fn overview_aggregates_sessions_by_local_day() {
        let conn = open_in_memory().unwrap();
        let nb = notebooks::create(
            &conn,
            NotebookInput {
                title: "Math".into(),
                description: None,
                icon: None,
                color: None,
            },
            NOW,
        )
        .unwrap();
        let file = StoredFile {
            file_name: "s.pdf".into(),
            kind: SourceKind::Pdf,
            size_bytes: 1,
        };
        sources::insert_file(&conn, &nb.id, "s", "Calculus", &file, NOW).unwrap();

        let session = |id: &str, start: i64, secs: u32| SessionInput {
            id: id.into(),
            source_id: "s".into(),
            started_at: start,
            ended_at: start + i64::from(secs) * 1000,
            duration_secs: secs,
            progress_start: None,
            progress_end: None,
        };
        log_session(&conn, session("a", NOW - DAY_MS, 20 * 60), NOW).unwrap();
        log_session(&conn, session("b", NOW - 3_600_000, 10 * 60), NOW).unwrap();
        // Re-sending a session updates it rather than double counting.
        log_session(&conn, session("b", NOW - 3_600_000, 15 * 60), NOW).unwrap();

        let o = overview(&conn, Path::new("/lib"), NOW, 0).unwrap();
        assert_eq!(o.minutes_today, 15);
        assert_eq!(o.streak_days, 2);
        assert_eq!(o.last_7_days.len(), 7);
        assert_eq!(o.last_7_days[5].minutes, 20);
        assert_eq!(o.last_7_days[6].day, "2026-01-01");

        // A duration longer than the wall-clock span is clamped.
        let mut bogus = session("c", NOW, 10_000);
        bogus.ended_at = NOW + 60_000;
        log_session(&conn, bogus, NOW).unwrap();
        assert_eq!(
            overview(&conn, Path::new("/lib"), NOW + 60_000, 0)
                .unwrap()
                .minutes_today,
            16
        );
    }
}
