//! Opening a repository in Visual Studio (the IDE, not VS Code).

use std::path::{Path, PathBuf};
use std::process::Command;

use gitr_core::discovery::DEFAULT_EXCLUDES;

/// How far below the repository's root a solution is looked for (`src/App/App.sln`).
const MAX_DEPTH: usize = 2;

/// Starts the newest installed Visual Studio on the repository's solution, or on its folder when
/// there is no solution or no telling which one is meant.
pub fn open(repo: &Path) -> Result<(), String> {
    let devenv = locate().ok_or("Visual Studio was not found. Install Visual Studio 2017 or later to open repositories in it.")?;
    let target = solution(repo).unwrap_or_else(|| repo.to_path_buf());
    // Full paths throughout, so nothing inside the repository is run by name.
    Command::new(&devenv)
        .arg(target)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not start Visual Studio ({}): {e}", devenv.display()))
}

/// `devenv.exe` is not on PATH. The Visual Studio Installer keeps `vswhere.exe`, which knows every
/// installation, at a fixed place. A release is preferred to a preview.
fn locate() -> Option<PathBuf> {
    let program_files = std::env::var_os("ProgramFiles(x86)").or_else(|| std::env::var_os("ProgramFiles"))?;
    let vswhere = Path::new(&program_files).join(r"Microsoft Visual Studio\Installer\vswhere.exe");
    if !vswhere.is_file() {
        return None;
    }
    let find = |extra: &[&str]| {
        let mut cmd = Command::new(&vswhere);
        cmd.args(["-nologo", "-latest", "-utf8", "-property", "productPath"]).args(extra).stdin(std::process::Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let out = cmd.output().ok().filter(|o| o.status.success())?;
        product_path(&String::from_utf8_lossy(&out.stdout)).filter(|p| p.is_file())
    };
    find(&[]).or_else(|| find(&["-prerelease"]))
}

/// The path in `vswhere -property productPath`'s output, which reads `productPath: C:\…\devenv.exe`.
fn product_path(output: &str) -> Option<PathBuf> {
    output.lines().find_map(|l| l.trim().strip_prefix("productPath:")).map(|p| PathBuf::from(p.trim()))
}

/// The one solution nearest the repository's root. None when the nearest level has several: Visual
/// Studio then opens the folder and lists them itself.
fn solution(repo: &Path) -> Option<PathBuf> {
    let mut level = vec![repo.to_path_buf()];
    for _ in 0..=MAX_DEPTH {
        let mut found = Vec::new();
        let mut below = Vec::new();
        for entry in level.iter().filter_map(|d| std::fs::read_dir(d).ok()).flatten().flatten() {
            let Ok(kind) = entry.file_type() else { continue };
            let name = entry.file_name().to_string_lossy().into_owned();
            if kind.is_file() && has_extension(&entry.path(), &["sln", "slnx"]) {
                found.push(entry.path());
            } else if kind.is_dir() && !name.starts_with('.') && !DEFAULT_EXCLUDES.iter().any(|e| e.eq_ignore_ascii_case(&name)) {
                below.push(entry.path());
            }
        }
        // App.sln beside App.slnx is one solution in two formats; every version reads the older one.
        let twins: Vec<PathBuf> = found.iter().filter(|p| has_extension(p, &["sln"])).map(|p| p.with_extension("")).collect();
        found.retain(|p| has_extension(p, &["sln"]) || !twins.contains(&p.with_extension("")));
        if !found.is_empty() {
            return if found.len() == 1 { found.pop() } else { None };
        }
        level = below;
    }
    None
}

fn has_extension(path: &Path, any_of: &[&str]) -> bool {
    path.extension().is_some_and(|e| any_of.iter().any(|x| e.eq_ignore_ascii_case(x)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn solution_in(files: &[&str]) -> Option<String> {
        let tmp = tempfile::tempdir().unwrap();
        for f in files {
            let p = tmp.path().join(f);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, "").unwrap();
        }
        solution(tmp.path()).map(|p| p.strip_prefix(tmp.path()).unwrap().to_string_lossy().replace('\\', "/"))
    }

    #[test]
    fn finds_the_solution_nearest_the_root() {
        assert_eq!(solution_in(&["App.sln", "samples/Demo.sln"]).as_deref(), Some("App.sln"));
        assert_eq!(solution_in(&["README.md", "src/App/App.slnx"]).as_deref(), Some("src/App/App.slnx"));
    }

    #[test]
    fn opens_the_folder_when_there_is_no_solution_or_several() {
        assert_eq!(solution_in(&["README.md"]), None);
        assert_eq!(solution_in(&["A.sln", "B.sln"]), None);
        assert_eq!(solution_in(&["a/A.sln", "b/B.sln"]), None);
        assert_eq!(solution_in(&["node_modules/x/X.sln", ".cache/Y.sln", "a/b/c/Deep.sln"]), None);
    }

    #[test]
    fn a_solution_in_both_formats_is_one_solution() {
        assert_eq!(solution_in(&["App.sln", "App.slnx"]).as_deref(), Some("App.sln"));
        assert_eq!(solution_in(&["App.sln", "Other.slnx"]), None);
    }

    #[test]
    fn reads_the_product_path_vswhere_prints() {
        let devenv = r"C:\Program Files\Microsoft Visual Studio\2022\Community\Common7\IDE\devenv.exe";
        assert_eq!(product_path(&format!("productPath: {devenv}\r\n")), Some(PathBuf::from(devenv)));
        assert_eq!(product_path(""), None);
    }
}
