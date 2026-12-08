use anyhow::Result;
use game_core::{create_starter_project, load_project, save_project, GameProject, ViewMode};
use rusqlite::Connection;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct AppState {
    pub data_dir: PathBuf,
    pub db: Mutex<Connection>,
    pub active_project_dir: Mutex<PathBuf>,
    pub active_project: Mutex<GameProject>,
}

impl AppState {
    pub fn initialize(data_dir: PathBuf) -> Result<Self> {
        std::fs::create_dir_all(&data_dir)?;
        let db_path = data_dir.join("library.sqlite");
        let db = asset_core::catalog::database(&db_path)?;

        let default_project_dir = data_dir.join("projects").join("thanh-van-khoi-nguyen");
        let (project_dir, project) = if default_project_dir.join("project.json").is_file() {
            load_project(&default_project_dir).unwrap_or_else(|_| {
                let p = create_starter_project("Tru Tiên Khởi Nguyên", ViewMode::Isometric25D);
                let _ = save_project(&default_project_dir, &p);
                (default_project_dir.clone(), p)
            })
        } else {
            let p = create_starter_project("Tru Tiên Khởi Nguyên", ViewMode::Isometric25D);
            save_project(&default_project_dir, &p)?;
            (default_project_dir, p)
        };

        Ok(Self {
            data_dir,
            db: Mutex::new(db),
            active_project_dir: Mutex::new(project_dir),
            active_project: Mutex::new(project),
        })
    }
}
