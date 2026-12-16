//! Small shared helpers: ids, clocks and local-day arithmetic.

pub const DAY_MS: i64 = 86_400_000;

/// A new globally unique, time-ordered id (UUIDv7).
pub fn new_id() -> String {
    uuid::Uuid::now_v7().to_string()
}

/// Current time in Unix milliseconds.
pub fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

/// Index of the local calendar day containing `ts_ms`, for a zone `utc_offset_minutes`
/// ahead of UTC (e.g. +180 for East Africa Time). The frontend passes its own offset,
/// so "today" always matches the device's clock.
pub fn local_day(ts_ms: i64, utc_offset_minutes: i32) -> i64 {
    (ts_ms + i64::from(utc_offset_minutes) * 60_000).div_euclid(DAY_MS)
}

/// `YYYY-MM-DD` for a local day index.
pub fn day_label(day: i64) -> String {
    chrono::DateTime::from_timestamp_millis(day * DAY_MS)
        .map(|d| d.format("%Y-%m-%d").to_string())
        .unwrap_or_default()
}

/// Decodes `%XX` escapes (as found in file and `content://` URIs).
pub fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(h), Some(l)) = (hex(bytes[i + 1]), hex(bytes[i + 2]))
        {
            out.push(h * 16 + l);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

/// Icons are names from the app's icon set, such as `book-open`: lowercase letters, digits
/// and dashes. Rejecting anything else keeps emoji and markup out of the database.
pub fn check_icon(icon: &str) -> crate::error::AppResult<()> {
    let valid = (1..=40).contains(&icon.len())
        && icon
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if valid {
        Ok(())
    } else {
        Err(crate::error::AppError::invalid(
            "Choose an icon from the list",
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icons_are_names_not_symbols() {
        assert!(check_icon("book-open").is_ok());
        assert!(check_icon("flask-conical").is_ok());
        assert!(check_icon("").is_err());
        assert!(check_icon("Book").is_err());
        assert!(check_icon("\u{1F4D8}").is_err());
        assert!(check_icon("<svg>").is_err());
    }

    #[test]
    fn local_day_respects_offset() {
        // 2026-01-01T22:30:00Z is already Jan 2 in UTC+3.
        let ts = 1_767_306_600_000;
        assert_eq!(day_label(local_day(ts, 0)), "2026-01-01");
        assert_eq!(day_label(local_day(ts, 180)), "2026-01-02");
        assert_eq!(day_label(local_day(ts, -300)), "2026-01-01");
    }

    #[test]
    fn decodes_percent_escapes() {
        assert_eq!(
            percent_decode("primary%3ADownload%2FMy%20Book.pdf"),
            "primary:Download/My Book.pdf"
        );
        assert_eq!(percent_decode("100%"), "100%");
        assert_eq!(percent_decode("%zz"), "%zz");
    }
}
