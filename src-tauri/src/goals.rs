//! Reading targets: "finish this book by a date" or "read it N minutes a day".

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::{AppError, AppResult};
use crate::sources::COMPLETE_AT;
use crate::stats::{self, minutes, streak};
use crate::util::{DAY_MS, local_day, new_id};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum GoalTarget {
    /// Finish the source by this moment (the start of the chosen local day).
    FinishBy { deadline: i64 },
    /// Read the source for at least this many minutes each day.
    DailyMinutes { minutes: u32 },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum GoalHealth {
    /// Ahead of the schedule, or today's minutes are done.
    OnTrack,
    /// Behind the pace needed to finish on time.
    Behind,
    /// Today's minutes are not done yet.
    Pending,
    /// The source is finished.
    Done,
    /// The deadline passed before the source was finished.
    Overdue,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct GoalStatus {
    pub source_id: String,
    pub target: GoalTarget,
    pub created_at: i64,
    pub health: GoalHealth,
    pub progress: f64,
    pub minutes_today: u32,
    pub met_today: bool,
    /// Consecutive days the goal was met (daily minutes) or read at all (finish by).
    pub streak_days: u32,
    /// Days left including today, for finish-by goals.
    pub days_left: Option<i64>,
    /// Fraction of the source to read per day from today to finish on time.
    pub daily_progress_needed: Option<f64>,
    /// Where progress should be by now on a straight-line pace.
    pub expected_progress: Option<f64>,
}

struct GoalRow {
    source_id: String,
    target: GoalTarget,
    start_progress: f64,
    created_at: i64,
    progress: f64,
}

/// Evaluates a goal against the reading done so far. Pure, so it can be tested
/// without a clock or database.
fn evaluate(
    goal: GoalRow,
    minutes_by_day: &BTreeMap<i64, u32>,
    now: i64,
    utc_offset_minutes: i32,
) -> GoalStatus {
    let today = local_day(now, utc_offset_minutes);
    let minutes_today = minutes_by_day.get(&today).copied().unwrap_or(0);
    let finished = goal.progress >= COMPLETE_AT;

    let mut status = GoalStatus {
        source_id: goal.source_id,
        target: goal.target.clone(),
        created_at: goal.created_at,
        health: GoalHealth::Pending,
        progress: goal.progress,
        minutes_today,
        met_today: false,
        streak_days: 0,
        days_left: None,
        daily_progress_needed: None,
        expected_progress: None,
    };

    match goal.target {
        GoalTarget::DailyMinutes { minutes: target } => {
            let met: BTreeSet<i64> = minutes_by_day
                .iter()
                .filter(|(_, m)| **m >= target)
                .map(|(d, _)| *d)
                .collect();
            status.met_today = minutes_today >= target;
            status.streak_days = streak(&met, today);
            status.health = if finished {
                GoalHealth::Done
            } else if status.met_today {
                GoalHealth::OnTrack
            } else {
                GoalHealth::Pending
            };
        }
        GoalTarget::FinishBy { deadline } => {
            let read: BTreeSet<i64> = minutes_by_day
                .iter()
                .filter(|(_, m)| **m >= 1)
                .map(|(d, _)| *d)
                .collect();
            let deadline_day = local_day(deadline, utc_offset_minutes);
            let created_day = local_day(goal.created_at, utc_offset_minutes);
            let days_left = deadline_day - today + 1;
            let total_days = (deadline_day - created_day + 1).max(1);
            let elapsed = (today - created_day).clamp(0, total_days);
            let expected = goal.start_progress
                + (1.0 - goal.start_progress) * (elapsed as f64 / total_days as f64);

            status.streak_days = streak(&read, today);
            status.met_today = minutes_today >= 1;
            status.days_left = Some(days_left.max(0));
            status.expected_progress = Some(expected.min(1.0));
            status.daily_progress_needed =
                (!finished && days_left > 0).then(|| (1.0 - goal.progress) / days_left as f64);
            status.health = if finished {
                GoalHealth::Done
            } else if days_left <= 0 {
                GoalHealth::Overdue
            } else if goal.progress + 0.005 >= expected {
                GoalHealth::OnTrack
            } else {
                GoalHealth::Behind
            };
        }
    }
    status
}

fn validate(target: &GoalTarget, now: i64) -> AppResult<()> {
    match target {
        GoalTarget::DailyMinutes { minutes } if !(1..=600).contains(minutes) => {
            Err(AppError::invalid("Pick between 1 and 600 minutes a day"))
        }
        GoalTarget::FinishBy { deadline } if *deadline < now - DAY_MS => {
            Err(AppError::invalid("Pick a finish date from today onwards"))
        }
        _ => Ok(()),
    }
}

/// Sets (or replaces) the reading target for a source.
pub fn set(conn: &Connection, source_id: &str, target: GoalTarget, now: i64) -> AppResult<()> {
    validate(&target, now)?;
    let progress: f64 = conn
        .query_row(
            "SELECT progress FROM sources WHERE id = ?1 AND deleted_at IS NULL",
            [source_id],
            |r| r.get(0),
        )
        .optional()?
        .ok_or_else(|| AppError::not_found("Source"))?;
    let (kind, daily_minutes, deadline) = match target {
        GoalTarget::FinishBy { deadline } => ("finishBy", None, Some(deadline)),
        GoalTarget::DailyMinutes { minutes } => ("dailyMinutes", Some(minutes), None),
    };
    conn.execute(
        "INSERT INTO goals (id, source_id, kind, daily_minutes, deadline, start_progress, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)
         ON CONFLICT (source_id) DO UPDATE SET
            kind = excluded.kind,
            daily_minutes = excluded.daily_minutes,
            deadline = excluded.deadline,
            start_progress = excluded.start_progress,
            created_at = excluded.created_at,
            updated_at = excluded.updated_at",
        params![new_id(), source_id, kind, daily_minutes, deadline, progress, now],
    )?;
    Ok(())
}

pub fn clear(conn: &Connection, source_id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM goals WHERE source_id = ?1", [source_id])?;
    Ok(())
}

/// Status of every goal in a notebook (or all notebooks).
pub fn statuses(
    conn: &Connection,
    notebook_id: Option<&str>,
    now: i64,
    utc_offset_minutes: i32,
) -> AppResult<Vec<GoalStatus>> {
    let mut stmt = conn.prepare(
        "SELECT g.source_id, g.kind, g.daily_minutes, g.deadline, g.start_progress, g.created_at, s.progress
         FROM goals g JOIN sources s ON s.id = g.source_id
         WHERE s.deleted_at IS NULL AND (?1 IS NULL OR s.notebook_id = ?1)",
    )?;
    let rows = stmt.query_map([notebook_id], |r| {
        let kind: String = r.get(1)?;
        let target = if kind == "dailyMinutes" {
            GoalTarget::DailyMinutes { minutes: r.get(2)? }
        } else {
            GoalTarget::FinishBy {
                deadline: r.get(3)?,
            }
        };
        Ok(GoalRow {
            source_id: r.get(0)?,
            target,
            start_progress: r.get(4)?,
            created_at: r.get(5)?,
            progress: r.get(6)?,
        })
    })?;

    let since = now - 400 * DAY_MS;
    rows.map(|row| {
        let row = row?;
        let by_day = stats::seconds_by_day(conn, since, Some(&row.source_id), utc_offset_minutes)?
            .into_iter()
            .map(|(day, secs)| (day, minutes(secs)))
            .collect();
        Ok(evaluate(row, &by_day, now, utc_offset_minutes))
    })
    .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_767_268_800_000; // 2026-01-01T12:00:00Z, local day index 20454 at UTC
    const TODAY: i64 = NOW / DAY_MS;

    fn row(target: GoalTarget, start: f64, created_days_ago: i64, progress: f64) -> GoalRow {
        GoalRow {
            source_id: "s".into(),
            target,
            start_progress: start,
            created_at: NOW - created_days_ago * DAY_MS,
            progress,
        }
    }

    #[test]
    fn daily_minutes_tracks_today_and_streak() {
        let by_day = BTreeMap::from([(TODAY - 2, 30), (TODAY - 1, 25), (TODAY, 10)]);
        let s = evaluate(
            row(GoalTarget::DailyMinutes { minutes: 20 }, 0.0, 5, 0.3),
            &by_day,
            NOW,
            0,
        );
        assert_eq!(
            (s.health, s.met_today, s.minutes_today, s.streak_days),
            (GoalHealth::Pending, false, 10, 2)
        );

        let by_day = BTreeMap::from([(TODAY - 1, 25), (TODAY, 21)]);
        let s = evaluate(
            row(GoalTarget::DailyMinutes { minutes: 20 }, 0.0, 5, 0.3),
            &by_day,
            NOW,
            0,
        );
        assert_eq!((s.health, s.streak_days), (GoalHealth::OnTrack, 2));
    }

    #[test]
    fn finish_by_compares_against_a_straight_line_pace() {
        // Ten-day goal set 5 days ago at 0%: halfway through the schedule.
        let deadline = NOW + 4 * DAY_MS;
        let ahead = evaluate(
            row(GoalTarget::FinishBy { deadline }, 0.0, 5, 0.6),
            &BTreeMap::new(),
            NOW,
            0,
        );
        assert_eq!(ahead.health, GoalHealth::OnTrack);
        assert_eq!(ahead.days_left, Some(5));
        assert!((ahead.expected_progress.unwrap() - 0.5).abs() < 1e-9);
        assert!((ahead.daily_progress_needed.unwrap() - 0.08).abs() < 1e-9);

        let behind = evaluate(
            row(GoalTarget::FinishBy { deadline }, 0.0, 5, 0.2),
            &BTreeMap::new(),
            NOW,
            0,
        );
        assert_eq!(behind.health, GoalHealth::Behind);

        let late = evaluate(
            row(
                GoalTarget::FinishBy {
                    deadline: NOW - 2 * DAY_MS,
                },
                0.0,
                9,
                0.7,
            ),
            &BTreeMap::new(),
            NOW,
            0,
        );
        assert_eq!(
            (late.health, late.days_left, late.daily_progress_needed),
            (GoalHealth::Overdue, Some(0), None)
        );

        let done = evaluate(
            row(GoalTarget::FinishBy { deadline }, 0.0, 5, 1.0),
            &BTreeMap::new(),
            NOW,
            0,
        );
        assert_eq!(done.health, GoalHealth::Done);
    }

    #[test]
    fn rejects_unreasonable_targets() {
        assert!(validate(&GoalTarget::DailyMinutes { minutes: 0 }, NOW).is_err());
        assert!(
            validate(
                &GoalTarget::FinishBy {
                    deadline: NOW - 3 * DAY_MS
                },
                NOW
            )
            .is_err()
        );
        assert!(
            validate(
                &GoalTarget::FinishBy {
                    deadline: NOW + DAY_MS
                },
                NOW
            )
            .is_ok()
        );
    }
}
