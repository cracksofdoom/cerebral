//! Flashcards with FSRS spaced-repetition scheduling.

use std::sync::LazyLock;

use chrono::{DateTime, Utc};
use rs_fsrs::FSRS;
use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::error::{AppError, AppResult};
use crate::util::new_id;

static SCHEDULER: LazyLock<FSRS> = LazyLock::new(FSRS::default);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum CardState {
    New,
    Learning,
    Review,
    Relearning,
}

impl From<rs_fsrs::State> for CardState {
    fn from(state: rs_fsrs::State) -> Self {
        match state {
            rs_fsrs::State::New => Self::New,
            rs_fsrs::State::Learning => Self::Learning,
            rs_fsrs::State::Review => Self::Review,
            rs_fsrs::State::Relearning => Self::Relearning,
        }
    }
}

impl From<CardState> for rs_fsrs::State {
    fn from(state: CardState) -> Self {
        match state {
            CardState::New => Self::New,
            CardState::Learning => Self::Learning,
            CardState::Review => Self::Review,
            CardState::Relearning => Self::Relearning,
        }
    }
}

impl CardState {
    fn from_db(value: i64) -> Self {
        match value {
            1 => Self::Learning,
            2 => Self::Review,
            3 => Self::Relearning,
            _ => Self::New,
        }
    }

    fn to_db(self) -> i64 {
        rs_fsrs::State::from(self) as i64
    }
}

/// How well an answer was recalled.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum Rating {
    Again,
    Hard,
    Good,
    Easy,
}

impl From<Rating> for rs_fsrs::Rating {
    fn from(rating: Rating) -> Self {
        match rating {
            Rating::Again => Self::Again,
            Rating::Hard => Self::Hard,
            Rating::Good => Self::Good,
            Rating::Easy => Self::Easy,
        }
    }
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Flashcard {
    pub id: String,
    pub notebook_id: String,
    pub source_id: Option<String>,
    pub highlight_id: Option<String>,
    pub front: String,
    pub back: String,
    pub due: i64,
    pub state: CardState,
    pub stability: f64,
    pub difficulty: f64,
    pub elapsed_days: i64,
    pub scheduled_days: i64,
    pub reps: i32,
    pub lapses: i32,
    pub last_review: Option<i64>,
    pub created_at: i64,
    pub updated_at: i64,
}

/// Milliseconds from now until the card would next be due, for each rating.
#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Intervals {
    pub again: i64,
    pub hard: i64,
    pub good: i64,
    pub easy: i64,
}

#[derive(Debug, Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ReviewItem {
    pub card: Flashcard,
    pub intervals: Intervals,
}

#[derive(Debug, Clone, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FlashcardInput {
    pub notebook_id: String,
    pub front: String,
    pub back: String,
    pub source_id: Option<String>,
    pub highlight_id: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FlashcardPatch {
    pub front: Option<String>,
    pub back: Option<String>,
}

const SELECT: &str = "
    SELECT id, notebook_id, source_id, highlight_id, front, back, due, state, stability,
        difficulty, elapsed_days, scheduled_days, reps, lapses, last_review, created_at, updated_at
    FROM flashcards
    WHERE deleted_at IS NULL";

fn from_row(row: &Row<'_>) -> rusqlite::Result<Flashcard> {
    Ok(Flashcard {
        id: row.get(0)?,
        notebook_id: row.get(1)?,
        source_id: row.get(2)?,
        highlight_id: row.get(3)?,
        front: row.get(4)?,
        back: row.get(5)?,
        due: row.get(6)?,
        state: CardState::from_db(row.get(7)?),
        stability: row.get(8)?,
        difficulty: row.get(9)?,
        elapsed_days: row.get(10)?,
        scheduled_days: row.get(11)?,
        reps: row.get(12)?,
        lapses: row.get(13)?,
        last_review: row.get(14)?,
        created_at: row.get(15)?,
        updated_at: row.get(16)?,
    })
}

fn at(ms: i64) -> DateTime<Utc> {
    DateTime::from_timestamp_millis(ms).unwrap_or_default()
}

impl Flashcard {
    fn to_fsrs(&self, now: i64) -> rs_fsrs::Card {
        rs_fsrs::Card {
            due: at(self.due),
            stability: self.stability,
            difficulty: self.difficulty,
            elapsed_days: self.elapsed_days,
            scheduled_days: self.scheduled_days,
            reps: self.reps,
            lapses: self.lapses,
            state: self.state.into(),
            last_review: at(self.last_review.unwrap_or(now)),
        }
    }

    fn intervals(&self, now: i64) -> Intervals {
        let preview = SCHEDULER.repeat(self.to_fsrs(now), at(now));
        let due_in = |rating: rs_fsrs::Rating| {
            preview
                .get(&rating)
                .map_or(0, |info| info.card.due.timestamp_millis() - now)
                .max(0)
        };
        Intervals {
            again: due_in(rs_fsrs::Rating::Again),
            hard: due_in(rs_fsrs::Rating::Hard),
            good: due_in(rs_fsrs::Rating::Good),
            easy: due_in(rs_fsrs::Rating::Easy),
        }
    }
}

fn clean(text: &str, what: &str) -> AppResult<String> {
    let text = text.trim();
    if text.is_empty() {
        return Err(AppError::invalid(format!(
            "The card's {what} can't be empty"
        )));
    }
    Ok(text.to_owned())
}

pub fn get(conn: &Connection, id: &str) -> AppResult<Flashcard> {
    conn.query_row(&format!("{SELECT} AND id = ?1"), [id], from_row)
        .optional()?
        .ok_or_else(|| AppError::not_found("Flashcard"))
}

pub fn list(conn: &Connection, notebook_id: &str) -> AppResult<Vec<Flashcard>> {
    let mut stmt = conn.prepare(&format!(
        "{SELECT} AND notebook_id = ?1 ORDER BY created_at DESC"
    ))?;
    let rows = stmt.query_map([notebook_id], from_row)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

/// Cards due now, most overdue first, optionally limited to one notebook.
pub fn review_queue(
    conn: &Connection,
    notebook_id: Option<&str>,
    now: i64,
    limit: u32,
) -> AppResult<Vec<ReviewItem>> {
    let mut stmt = conn.prepare(&format!(
        "{SELECT} AND due <= ?1 AND (?2 IS NULL OR notebook_id = ?2) ORDER BY due LIMIT ?3"
    ))?;
    let rows = stmt.query_map(params![now, notebook_id, limit], from_row)?;
    rows.map(|card| {
        let card = card?;
        Ok(ReviewItem {
            intervals: card.intervals(now),
            card,
        })
    })
    .collect()
}

pub fn create(conn: &Connection, input: FlashcardInput, now: i64) -> AppResult<Flashcard> {
    let id = new_id();
    conn.execute(
        "INSERT INTO flashcards (id, notebook_id, source_id, highlight_id, front, back, due, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?7)",
        params![
            id,
            input.notebook_id,
            input.source_id,
            input.highlight_id,
            clean(&input.front, "front")?,
            clean(&input.back, "back")?,
            now
        ],
    )?;
    get(conn, &id)
}

pub fn update(
    conn: &Connection,
    id: &str,
    patch: FlashcardPatch,
    now: i64,
) -> AppResult<Flashcard> {
    let front = patch
        .front
        .as_deref()
        .map(|f| clean(f, "front"))
        .transpose()?;
    let back = patch
        .back
        .as_deref()
        .map(|b| clean(b, "back"))
        .transpose()?;
    let changed = conn.execute(
        "UPDATE flashcards SET front = COALESCE(?2, front), back = COALESCE(?3, back), updated_at = ?4
         WHERE id = ?1 AND deleted_at IS NULL",
        params![id, front, back, now],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Flashcard"));
    }
    get(conn, id)
}

pub fn delete(conn: &Connection, id: &str, now: i64) -> AppResult<()> {
    let changed = conn.execute(
        "UPDATE flashcards SET deleted_at = ?2, updated_at = ?2 WHERE id = ?1 AND deleted_at IS NULL",
        params![id, now],
    )?;
    if changed == 0 {
        return Err(AppError::not_found("Flashcard"));
    }
    Ok(())
}

/// Grades a card, reschedules it with FSRS and logs the review.
pub fn review(conn: &mut Connection, id: &str, rating: Rating, now: i64) -> AppResult<Flashcard> {
    let card = get(conn, id)?;
    let next = SCHEDULER.next(card.to_fsrs(now), at(now), rating.into());
    let c = next.card;
    let log = next.review_log;

    let tx = conn.transaction()?;
    tx.execute(
        "UPDATE flashcards SET due = ?2, stability = ?3, difficulty = ?4, elapsed_days = ?5,
            scheduled_days = ?6, reps = ?7, lapses = ?8, state = ?9, last_review = ?10, updated_at = ?10
         WHERE id = ?1",
        params![
            id,
            c.due.timestamp_millis(),
            c.stability,
            c.difficulty,
            c.elapsed_days,
            c.scheduled_days,
            c.reps,
            c.lapses,
            CardState::from(c.state).to_db(),
            now
        ],
    )?;
    tx.execute(
        "INSERT INTO review_logs (id, flashcard_id, rating, state, elapsed_days, scheduled_days, reviewed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            new_id(),
            id,
            log.rating as i64,
            CardState::from(log.state).to_db(),
            log.elapsed_days,
            log.scheduled_days,
            now
        ],
    )?;
    tx.commit()?;
    get(conn, id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::open_in_memory;
    use crate::notebooks::{self, NotebookInput};
    use crate::util::DAY_MS;

    const NOW: i64 = 1_767_225_600_000; // 2026-01-01T00:00:00Z

    fn setup() -> (Connection, String) {
        let conn = open_in_memory().unwrap();
        let nb = notebooks::create(
            &conn,
            NotebookInput {
                title: "Spanish".into(),
                description: None,
                icon: None,
                color: None,
            },
            NOW,
        )
        .unwrap();
        (conn, nb.id)
    }

    fn card(conn: &Connection, notebook_id: &str) -> Flashcard {
        create(
            conn,
            FlashcardInput {
                notebook_id: notebook_id.into(),
                front: "el libro".into(),
                back: "the book".into(),
                source_id: None,
                highlight_id: None,
            },
            NOW,
        )
        .unwrap()
    }

    #[test]
    fn new_cards_are_due_immediately_with_increasing_intervals() {
        let (conn, nb) = setup();
        card(&conn, &nb);
        let queue = review_queue(&conn, Some(&nb), NOW, 20).unwrap();
        assert_eq!(queue.len(), 1);
        let i = &queue[0].intervals;
        assert!(
            i.again <= i.hard && i.hard <= i.good && i.good < i.easy,
            "{i:?}"
        );
        assert!(
            i.easy >= DAY_MS,
            "easy should push a new card out by days: {i:?}"
        );
    }

    #[test]
    fn reviewing_reschedules_and_logs() {
        let (mut conn, nb) = setup();
        let c = card(&conn, &nb);
        let reviewed = review(&mut conn, &c.id, Rating::Easy, NOW).unwrap();
        assert_eq!(reviewed.state, CardState::Review);
        assert_eq!(reviewed.reps, 1);
        assert!(reviewed.due > NOW + DAY_MS);
        assert!(
            review_queue(&conn, None, NOW + 60_000, 20)
                .unwrap()
                .is_empty()
        );

        let logs: i64 = conn
            .query_row("SELECT COUNT(*) FROM review_logs", [], |r| r.get(0))
            .unwrap();
        assert_eq!(logs, 1);

        // A lapse brings it back soon.
        let later = reviewed.due + 1;
        let forgotten = review(&mut conn, &c.id, Rating::Again, later).unwrap();
        assert_eq!(forgotten.state, CardState::Relearning);
        assert_eq!(forgotten.lapses, 1);
        assert!(forgotten.due < later + DAY_MS);
    }

    #[test]
    fn validates_and_edits_cards() {
        let (conn, nb) = setup();
        let c = card(&conn, &nb);
        let c = update(
            &conn,
            &c.id,
            FlashcardPatch {
                back: Some("the book (m.)".into()),
                front: None,
            },
            NOW + 1,
        )
        .unwrap();
        assert_eq!(c.back, "the book (m.)");
        assert!(
            update(
                &conn,
                &c.id,
                FlashcardPatch {
                    front: Some("  ".into()),
                    back: None
                },
                NOW
            )
            .is_err()
        );
        delete(&conn, &c.id, NOW + 2).unwrap();
        assert!(list(&conn, &nb).unwrap().is_empty());
    }
}
