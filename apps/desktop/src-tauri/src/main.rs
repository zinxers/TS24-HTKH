// Bản release không mở cửa sổ console trên Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    ts24_htkh_desktop::run()
}
