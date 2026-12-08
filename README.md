# Tru Tiên Game Studio

Ứng dụng desktop hợp nhất **Kho Tài Nguyên Game** (kế thừa lõi Rust từ [TruTienDemo](https://github.com/Zinit-mid/TruTienDemo)) và **Trình Làm Game 2D / 2.5D Isometric / 3D (Three.js + Bevy 3D Native)** trong cùng một ứng dụng **Tauri v2 (Lõi Rust + Giao diện React/TypeScript)**.

## Kiến trúc Workspace

- `crates/asset-core` *(Rust)*: Lõi quét, giải mã và chuyển đổi tài nguyên từ `TruTienDemo` (`ZIP`, `RAR4/5`, `UnityFS/SerializedFile`, `Godot PCK/CTEX`, `Messiah MPK`, `Valve VPK/VTF`, `Quake PAK`, ảnh đa định dạng, âm thanh, mô hình 3D `GLB/glTF`, dựng sprite `4/8/16/32` hướng, thư viện SQLite).
- `crates/game-core` *(Rust)*: Định dạng dự án chuẩn `project.json` (schema v3) dùng chung cho **2D Top-Down**, **2.5D Isometric/Y-Sort** và **Cảnh 3D** (bản đồ nhiều lớp + ảnh tileset thật, cấu hình camera/ánh sáng/sương mù 3D, thực thể NPC/Quái/Boss + tọa độ/tỷ lệ 3D, kỹ năng 4 loại, vật phẩm, nhiệm vụ, cây hội thoại phân nhánh).
- `crates/exporter` *(Rust)*:
  - **HTML5 / WebGL Độc lập**: Xuất trọn gói `index.html` + `runtime.js` + `project.json` + `assets/` chơi ngay trên trình duyệt (2D/2.5D tileset thật, hội thoại phân nhánh, nhiệm vụ, túi đồ, chiêu thức).
  - **Bevy Native Standalone**: Đóng gói `project.json` + `assets/` kèm tệp thực thi `bevy-runtime` (`.exe`).
  - **Godot 4 Project**: Xuất `project.godot`, `scenes/Main.tscn` (2D/2.5D) và `scenes/Main3D.tscn` (`Node3D`/`CharacterBody3D`/`Camera3D`) cùng `project.json` và `assets/`.
- `crates/bevy-runtime` *(Rust)*: Runtime native đọc chung `project.json` — bật `--features native-window` để biên dịch cửa sổ đồ họa Bevy hỗ trợ cả **2D/2.5D** lẫn **3D PBR + nạp mô hình `.glb`**.
- `apps/studio` *(Tauri v2 + React/TypeScript + Three.js)*:
  - **1. Kho tài nguyên**: Quét thư mục/gói game, tìm game Steam/Epic, xem trước ảnh/metadata 3D, dựng sprite `4/8/16/32` hướng từ GLB và đưa thẳng vào dự án.
  - **2. Bản đồ & Cảnh 3D**: Chuyển đổi tức thì **2D Top-Down ↔ 2.5D Isometric ↔ Cảnh 3D Three.js** (xoay/zoom camera 3D, bấm tô ô trực tiếp trên địa hình 3D, Tileset Grid Picker trực quan, cài đặt nắng/sương mù/camera 3D).
  - **3. Nhân vật**: Xem trước xoay **2D đa hướng** và **3D GLB Turntable (Three.js)**, chỉnh chỉ số RPG, gắn sprite & mô hình `.glb`.
  - **4. Kỹ năng & Hội thoại**: Trình chỉnh trực quan **Cây hội thoại phân nhánh**, **Nhiệm vụ**, **Kỹ năng** và **Vật phẩm**.
  - **Chạy thử trực tiếp** (**2D / 2.5D / 3D Three.js** nhúng + nút mở **Bevy Native**) & **Xuất game**.

## Chạy phát triển & Kiểm thử

```bash
# Kiểm thử lõi Rust (asset-core, game-core, exporter, bevy-runtime)
cargo test -p asset-core -p game-core -p exporter -p bevy-runtime

# Kiểm tra toàn bộ workspace gồm cả Tauri v2 Desktop backend
cargo check --workspace

# Chạy giao diện Studio ở chế độ trình duyệt
cd apps/studio
npm install
npm run dev

# Chạy bản Desktop Tauri v2 đầy đủ
npx tauri dev

# Biên dịch Bevy Native Runtime (2D / 2.5D / 3D PBR + GLB)
cargo build -p bevy-runtime --release --features native-window
```
