# LEGO Builder 3D — iOS App (Capacitor + Three.js)

Ứng dụng lắp ghép LEGO 3D tự do chạy toàn màn hình trên iPhone/iPad (offline hoàn toàn nhờ đóng gói `three@0.170.0` và Capacitor 6 vào bundle).

## Cấu trúc thư mục

```text
lego-builder-ios/
├── .github/
│   └── workflows/
│       └── build-ipa.yml      # Tự động build app-unsigned.ipa trên macOS
├── .gitignore
├── package.json
├── capacitor.config.json
├── scripts/
│   ├── prepare-www.mjs        # Đóng gói src/app.js + Three.js -> www/
│   └── configure-ios.mjs      # Cấu hình Podfile (không ký) & tạo AppIcon 1024x1024
├── src/
│   ├── index.html             # Giao diện + Safe-area toàn màn hình iOS
│   └── app.js                 # Logic 3D LEGO + Capacitor Native Bridge
└── README.md
```

## Các bước đẩy code lên GitHub và tải file `.ipa`

1. **Tạo repository mới trên GitHub** (chế độ Public hoặc Private đều được).
2. **Đẩy thư mục `lego-builder-ios` lên nhánh `main`** (mở Terminal/PowerShell ngay bên trong thư mục `lego-builder-ios`):
   ```bash
   git init
   git add .
   git commit -m "Initial LEGO Builder 3D iOS Capacitor app"
   git branch -M main
   git remote add origin https://github.com/<ten-cua-ban>/<ten-repo>.git
   git push -u origin main
   ```
3. **Chờ GitHub Actions biên dịch tự động**:
   - Vào tab **Actions** trên repository GitHub của bạn -> chọn workflow **Build Unsigned iOS IPA**.
   - Nếu cần chạy thủ công, bấm **Run workflow**.
4. **Tải file `app-unsigned.ipa`**:
   - Khi workflow chạy xong (dấu tích xanh), cuộn xuống mục **Artifacts** ở cuối trang run đó và bấm tải **`app-unsigned-ipa`** (giải nén sẽ ra `app-unsigned.ipa`).
5. **Cài lên iPhone / iPad**:
   - Dùng **Sideloadly**, **AltStore**, hoặc **TrollStore** trên máy tính/iPhone để ký nhanh bằng Apple ID miễn phí (hoặc cài trực tiếp qua TrollStore) và cài vào iPhone/iPad.
