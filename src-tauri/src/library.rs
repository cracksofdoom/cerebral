//! The on-disk library: imported files are copied into the app's data directory so
//! they survive the original being moved, and so Android `content://` picks keep working.

use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::Path;

use crate::error::{AppError, AppResult};
use crate::sources::SourceKind;
use crate::util::percent_decode;

/// Bytes read up front to identify a file by its signature.
const HEAD_LEN: u64 = 4096;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct StoredFile {
    pub file_name: String,
    pub kind: SourceKind,
    pub size_bytes: u64,
}

/// Streams `reader` into the library as `<id>.<ext>`, detecting the kind of document
/// from its extension and contents. The copy is written to a temporary file and
/// renamed, so a failed import never leaves a half-written document behind.
pub fn store(
    reader: &mut impl Read,
    original_name: &str,
    library_dir: &Path,
    id: &str,
) -> AppResult<StoredFile> {
    fs::create_dir_all(library_dir)?;

    let mut head = Vec::with_capacity(HEAD_LEN as usize);
    reader.by_ref().take(HEAD_LEN).read_to_end(&mut head)?;
    let ext = extension(original_name);
    if let Some(reason) = known_unsupported(ext.as_deref(), &head) {
        return Err(AppError::unsupported(format!(
            "“{original_name}”: {reason}"
        )));
    }
    let kind = detect_kind(ext.as_deref(), &head).ok_or_else(|| {
        AppError::unsupported(format!(
            "“{original_name}” isn't a supported type. Import PDF, EPUB, Word, text, Markdown, image, video or audio files."
        ))
    })?;

    let file_name = format!("{id}.{}", file_extension(kind, ext.as_deref(), &head));
    let final_path = library_dir.join(&file_name);
    let tmp_path = library_dir.join(format!("{file_name}.part"));

    match write_file(&tmp_path, &head, reader) {
        Ok(size_bytes) => {
            fs::rename(&tmp_path, &final_path)?;
            Ok(StoredFile {
                file_name,
                kind,
                size_bytes,
            })
        }
        Err(err) => {
            let _ = fs::remove_file(&tmp_path);
            Err(err.into())
        }
    }
}

fn write_file(path: &Path, head: &[u8], rest: &mut impl Read) -> io::Result<u64> {
    let mut out = File::create(path)?;
    out.write_all(head)?;
    let copied = io::copy(rest, &mut out)?;
    out.sync_all()?;
    Ok(head.len() as u64 + copied)
}

/// Removes a stored file; a file that is already gone is not an error.
pub fn remove(library_dir: &Path, file_name: &str) -> AppResult<()> {
    match fs::remove_file(library_dir.join(file_name)) {
        Err(err) if err.kind() != io::ErrorKind::NotFound => Err(err.into()),
        _ => Ok(()),
    }
}

/// Best-effort human name for a picked file: a desktop path, a `file://` URL or an
/// Android `content://` URI such as `…/document/primary%3ADownload%2FBook.pdf`.
pub fn display_name(path: &str) -> String {
    let decoded = percent_decode(path);
    let trimmed = decoded.trim_end_matches(['/', '\\']);
    let last = trimmed.rsplit(['/', '\\']).next().unwrap_or(trimmed);
    let last = last.rsplit(':').next().unwrap_or(last).trim();
    if last.is_empty() {
        "Untitled".to_owned()
    } else {
        last.to_owned()
    }
}

/// A readable title from a file name: no extension, separators turned into spaces.
pub fn title_from_name(name: &str) -> String {
    let stem = match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() && ext.len() <= 8 => stem,
        _ => name,
    };
    let title = stem
        .replace(['_', '+'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    if title.is_empty() {
        "Untitled".to_owned()
    } else {
        title
    }
}

fn extension(name: &str) -> Option<String> {
    let (_, ext) = name.rsplit_once('.')?;
    let ext = ext.to_ascii_lowercase();
    (!ext.is_empty() && ext.len() <= 8 && ext.chars().all(|c| c.is_ascii_alphanumeric()))
        .then_some(ext)
}

fn kind_for_extension(ext: &str) -> Option<SourceKind> {
    Some(match ext {
        "pdf" => SourceKind::Pdf,
        "epub" => SourceKind::Epub,
        "md" | "markdown" | "mdown" | "mkd" => SourceKind::Markdown,
        "txt" | "text" => SourceKind::Text,
        "docx" => SourceKind::Docx,
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "avif" | "bmp" | "svg" => SourceKind::Image,
        "mp4" | "m4v" | "mov" | "webm" | "mkv" | "ogv" => SourceKind::Video,
        "mp3" | "m4a" | "aac" | "wav" | "ogg" | "oga" | "opus" | "flac" => SourceKind::Audio,
        _ => return None,
    })
}

/// Identifies a document from its extension, falling back to its first bytes (Android
/// pickers often hand over URIs without a file extension).
pub fn detect_kind(ext: Option<&str>, head: &[u8]) -> Option<SourceKind> {
    if head.starts_with(b"%PDF") {
        return Some(SourceKind::Pdf);
    }
    if is_epub(head) {
        return Some(SourceKind::Epub);
    }
    if image_format(head).is_some() {
        return Some(SourceKind::Image);
    }
    if is_docx(head) {
        return Some(SourceKind::Docx);
    }
    if let Some(kind) = ext.and_then(kind_for_extension) {
        return Some(kind);
    }
    if is_svg(head) {
        return Some(SourceKind::Image);
    }
    sniff_media(head).or_else(|| looks_like_text(head).then_some(SourceKind::Text))
}

/// Files people are likely to try that Cerebral can't display, with what to do instead.
fn known_unsupported(ext: Option<&str>, head: &[u8]) -> Option<&'static str> {
    if is_heif(head) || matches!(ext, Some("heic" | "heif")) {
        return Some(
            "HEIC photos can't be shown yet. Export the photo as JPEG or PNG and import that.",
        );
    }
    if head.starts_with(&[0xD0, 0xCF, 0x11, 0xE0]) || ext == Some("doc") {
        return Some(
            "older .doc files can't be opened. Save the document as .docx and import that.",
        );
    }
    None
}

/// The file extension for a recognised raster image signature.
fn image_format(head: &[u8]) -> Option<&'static str> {
    if head.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("png")
    } else if head.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("jpg")
    } else if head.starts_with(b"GIF87a") || head.starts_with(b"GIF89a") {
        Some("gif")
    } else if head.starts_with(b"RIFF") && head.get(8..12) == Some(b"WEBP") {
        Some("webp")
    } else if head.get(4..8) == Some(b"ftyp") && matches!(head.get(8..12), Some(b"avif" | b"avis"))
    {
        Some("avif")
    } else {
        None
    }
}

/// HEIC/HEIF photos (the iPhone default) share the ISO media container with MP4 video.
fn is_heif(head: &[u8]) -> bool {
    head.get(4..8) == Some(b"ftyp")
        && matches!(
            head.get(8..12),
            Some(b"heic" | b"heix" | b"hevc" | b"heim" | b"heis" | b"mif1" | b"msf1")
        )
}

/// A Word document: a zip whose first entry is the package manifest and that holds `word/`.
fn is_docx(head: &[u8]) -> bool {
    const MANIFEST: &[u8] = b"[Content_Types].xml";
    head.starts_with(b"PK\x03\x04")
        && head.get(30..30 + MANIFEST.len()) == Some(MANIFEST)
        && head.windows(5).any(|w| w == b"word/")
}

fn is_svg(head: &[u8]) -> bool {
    let Ok(text) = std::str::from_utf8(&head[..head.len().min(1024)]) else {
        return false;
    };
    let text = text.trim_start_matches('\u{feff}').trim_start();
    text.starts_with("<svg") || (text.starts_with("<?xml") && text.contains("<svg"))
}

fn is_epub(head: &[u8]) -> bool {
    head.starts_with(b"PK\x03\x04")
        && head.get(30..38) == Some(b"mimetype")
        && head.get(38..58) == Some(b"application/epub+zip")
}

fn sniff_media(head: &[u8]) -> Option<SourceKind> {
    if head.get(4..8) == Some(b"ftyp") {
        let brand = head.get(8..12)?;
        return Some(if brand == b"M4A " || brand == b"M4B " {
            SourceKind::Audio
        } else {
            SourceKind::Video
        });
    }
    if head.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        return Some(SourceKind::Video);
    }
    if head.starts_with(b"ID3")
        || head.starts_with(b"OggS")
        || head.starts_with(b"fLaC")
        || (head.starts_with(b"RIFF") && head.get(8..12) == Some(b"WAVE"))
        || matches!(head, [0xFF, 0xFB | 0xF3 | 0xF2, ..])
    {
        return Some(SourceKind::Audio);
    }
    None
}

fn looks_like_text(head: &[u8]) -> bool {
    if head.is_empty() || head.contains(&0) {
        return false;
    }
    match std::str::from_utf8(head) {
        Ok(_) => true,
        // The 4 KiB window may cut a multi-byte character in half.
        Err(err) => err.error_len().is_none() && err.valid_up_to() + 4 > head.len(),
    }
}

fn file_extension(kind: SourceKind, ext: Option<&str>, head: &[u8]) -> String {
    if let Some(ext) = ext
        && kind_for_extension(ext) == Some(kind)
    {
        return if ext == "jpeg" {
            "jpg".to_owned()
        } else {
            ext.to_owned()
        };
    }
    match kind {
        SourceKind::Pdf => "pdf",
        SourceKind::Epub => "epub",
        SourceKind::Markdown => "md",
        SourceKind::Docx => "docx",
        SourceKind::Image => image_format(head).unwrap_or("svg"),
        SourceKind::Video => "mp4",
        SourceKind::Audio => "mp3",
        _ => "txt",
    }
    .to_owned()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_by_signature_before_extension() {
        assert_eq!(
            detect_kind(Some("bin"), b"%PDF-1.7 ..."),
            Some(SourceKind::Pdf)
        );
        let mut epub = b"PK\x03\x04".to_vec();
        epub.resize(30, 0);
        epub.extend_from_slice(b"mimetypeapplication/epub+zip");
        assert_eq!(detect_kind(None, &epub), Some(SourceKind::Epub));
    }

    #[test]
    fn detects_media_and_text_without_extension() {
        assert_eq!(
            detect_kind(None, b"\0\0\0\x20ftypisom...."),
            Some(SourceKind::Video)
        );
        assert_eq!(
            detect_kind(None, b"\0\0\0\x20ftypM4A ...."),
            Some(SourceKind::Audio)
        );
        assert_eq!(detect_kind(None, b"ID3\x04..."), Some(SourceKind::Audio));
        assert_eq!(
            detect_kind(None, "Plain notes — ünïcode".as_bytes()),
            Some(SourceKind::Text)
        );
        assert_eq!(detect_kind(None, b"\x00\x01\x02binary"), None);
        assert_eq!(
            detect_kind(Some("md"), b"# Title"),
            Some(SourceKind::Markdown)
        );
    }

    #[test]
    fn names_from_paths_and_content_uris() {
        assert_eq!(
            display_name("/Users/me/Books/Deep_Work.pdf"),
            "Deep_Work.pdf"
        );
        assert_eq!(
            display_name(r"C:\Books\Atomic Habits.epub"),
            "Atomic Habits.epub"
        );
        assert_eq!(
            display_name(
                "content://com.android.externalstorage.documents/document/primary%3ADownload%2FSICP.pdf"
            ),
            "SICP.pdf"
        );
        assert_eq!(
            display_name("content://media/document/msf%3A1000001234"),
            "1000001234"
        );
        assert_eq!(title_from_name("Deep_Work.pdf"), "Deep Work");
        assert_eq!(title_from_name("notes"), "notes");
    }

    #[test]
    fn detects_images_and_word_documents() {
        assert_eq!(
            detect_kind(None, b"\x89PNG\r\n\x1a\n...."),
            Some(SourceKind::Image)
        );
        assert_eq!(
            detect_kind(Some("bin"), &[0xFF, 0xD8, 0xFF, 0xE0]),
            Some(SourceKind::Image)
        );
        assert_eq!(
            detect_kind(None, b"RIFF\0\0\0\0WEBPVP8 "),
            Some(SourceKind::Image)
        );
        assert_eq!(
            detect_kind(None, b"\0\0\0\x1cftypavif...."),
            Some(SourceKind::Image)
        );
        // WAV shares the RIFF container with WebP.
        assert_eq!(
            detect_kind(None, b"RIFF\0\0\0\0WAVEfmt "),
            Some(SourceKind::Audio)
        );
        assert_eq!(
            detect_kind(
                None,
                b"<?xml version=\"1.0\"?>\n<svg xmlns=\"http://www.w3.org/2000/svg\"/>"
            ),
            Some(SourceKind::Image)
        );
        assert_eq!(detect_kind(Some("svg"), b"<svg/>"), Some(SourceKind::Image));

        let mut docx = b"PK\x03\x04".to_vec();
        docx.resize(30, 0);
        docx.extend_from_slice(b"[Content_Types].xml ... PK word/document.xml");
        assert_eq!(detect_kind(None, &docx), Some(SourceKind::Docx));
        assert_eq!(
            detect_kind(Some("docx"), b"PK\x03\x04"),
            Some(SourceKind::Docx)
        );
    }

    #[test]
    fn explains_heic_and_legacy_word_files() {
        let dir = tempfile::tempdir().unwrap();
        let mut heic: &[u8] = b"\0\0\0\x18ftypheic....";
        let err = store(&mut heic, "IMG_0001.HEIC", dir.path(), "a").unwrap_err();
        assert!(err.message.contains("JPEG"), "{}", err.message);

        let mut doc: &[u8] = &[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1];
        let err = store(&mut doc, "Essay.doc", dir.path(), "b").unwrap_err();
        assert!(err.message.contains(".docx"), "{}", err.message);
    }

    #[test]
    fn names_images_by_their_format() {
        let dir = tempfile::tempdir().unwrap();
        let mut png: &[u8] = b"\x89PNG\r\n\x1a\nrest";
        let stored = store(&mut png, "content-without-ext", dir.path(), "img").unwrap();
        assert_eq!(stored.file_name, "img.png");
        let mut jpeg: &[u8] = &[0xFF, 0xD8, 0xFF, 0xE1, 0x00];
        let stored = store(&mut jpeg, "Photo.JPEG", dir.path(), "jpg").unwrap();
        assert_eq!(stored.file_name, "jpg.jpg");
    }

    #[test]
    fn stores_atomically_with_canonical_extension() {
        let dir = tempfile::tempdir().unwrap();
        let mut data: &[u8] = b"%PDF-1.4 rest of the file";
        let stored = store(&mut data, "content-without-ext", dir.path(), "abc").unwrap();
        assert_eq!(stored.file_name, "abc.pdf");
        assert_eq!(stored.kind, SourceKind::Pdf);
        assert_eq!(stored.size_bytes, 25);
        assert_eq!(
            fs::read(dir.path().join("abc.pdf")).unwrap(),
            b"%PDF-1.4 rest of the file"
        );
        assert!(!dir.path().join("abc.pdf.part").exists());

        let mut binary: &[u8] = b"\x00\x01garbage";
        assert!(store(&mut binary, "x.bin", dir.path(), "def").is_err());
        remove(dir.path(), "abc.pdf").unwrap();
        remove(dir.path(), "abc.pdf").unwrap();
    }
}
