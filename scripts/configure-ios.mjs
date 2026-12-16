import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const iosAppDir = path.join(rootDir, 'ios', 'App');

// 1. Patch Podfile to disable code signing on CocoaPods resource/framework targets
const podfilePath = path.join(iosAppDir, 'Podfile');
if (fs.existsSync(podfilePath)) {
  let podfile = fs.readFileSync(podfilePath, 'utf8');
  podfile = podfile.replace(/platform :ios,\s*'[\d.]+'/, "platform :ios, '14.0'");
  if (!podfile.includes('CODE_SIGNING_ALLOWED')) {
    const signingPatch = `
post_install do |installer|
  if defined?(assertDeploymentTarget)
    assertDeploymentTarget(installer)
  end
  installer.pods_project.targets.each do |target|
    target.build_configurations.each do |config|
      config.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'
      config.build_settings['CODE_SIGNING_REQUIRED'] = 'NO'
      config.build_settings['CODE_SIGN_IDENTITY'] = ''
    end
  end
end
`;
    if (/post_install do \|installer\|[\s\S]*?^end/m.test(podfile)) {
      podfile = podfile.replace(/post_install do \|installer\|[\s\S]*?^end/m, signingPatch.trim());
    } else {
      podfile += `\n${signingPatch}`;
    }
  }
  fs.writeFileSync(podfilePath, podfile, 'utf8');
  console.log('Patched Podfile for unsigned iOS build.');
}

// 2. Generate crisp 1024x1024 LEGO Brick AppIcon PNG (pure Node zlib, zero native deps)
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(tag, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tagBuf = Buffer.from(tag, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([tagBuf, data])), 0);
  return Buffer.concat([len, tagBuf, data, crcBuf]);
}

function generateLegoIconPng(size = 1024) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const studCenters = [
    [size * 0.34, size * 0.34],
    [size * 0.66, size * 0.34],
    [size * 0.34, size * 0.66],
    [size * 0.66, size * 0.66]
  ];
  const rOuter = size * 0.115;
  const rInner = size * 0.092;

  for (let y = 0; y < size; y++) {
    const rowOff = y * (size * 4 + 1);
    raw[rowOff] = 0;
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      // Rich red-orange gradient background (matching LEGO brick)
      let r = Math.round(232 - ny * 48 + (1 - nx) * 14);
      let g = Math.round(48 - ny * 16 + (1 - nx) * 10);
      let b = Math.round(36 - ny * 10);

      for (const [cx, cy] of studCenters) {
        const dx = x - cx;
        const dy = y - cy;
        const dShadow = Math.hypot(dx - size * 0.012, dy - size * 0.02);
        if (dShadow < rOuter) {
          r = Math.round(r * 0.72);
          g = Math.round(g * 0.72);
          b = Math.round(b * 0.72);
        }
        const d = Math.hypot(dx, dy);
        if (d < rOuter) {
          // Rim shading
          r = 205; g = 34; b = 26;
          if (d < rInner) {
            // Top stud highlight
            const shade = 1 - (dx + dy) / (rInner * 4);
            r = Math.min(255, Math.round(244 + shade * 18));
            g = Math.min(255, Math.round(68 + shade * 20));
            b = Math.min(255, Math.round(54 + shade * 16));
          }
        }
      }

      const px = rowOff + 1 + x * 4;
      raw[px] = Math.max(0, Math.min(255, r));
      raw[px + 1] = Math.max(0, Math.min(255, g));
      raw[px + 2] = Math.max(0, Math.min(255, b));
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

const iconSetDir = path.join(iosAppDir, 'App', 'Assets.xcassets', 'AppIcon.appiconset');
if (fs.existsSync(iconSetDir)) {
  const iconPng = generateLegoIconPng(1024);
  fs.writeFileSync(path.join(iconSetDir, 'AppIcon-512@2x.png'), iconPng);
  const contents = {
    images: [
      {
        filename: 'AppIcon-512@2x.png',
        idiom: 'universal',
        platform: 'ios',
        size: '1024x1024'
      }
    ],
    info: {
      author: 'xcode',
      version: 1
    }
  };
  fs.writeFileSync(path.join(iconSetDir, 'Contents.json'), JSON.stringify(contents, null, 2));
  console.log('Generated 1024x1024 AppIcon PNG.');
}

// 3. Patch Info.plist cleanly (Fullscreen, File Sharing, Photo Library/Camera permissions)
const infoPlistPath = path.join(iosAppDir, 'App', 'Info.plist');
if (fs.existsSync(infoPlistPath)) {
  let plist = fs.readFileSync(infoPlistPath, 'utf8');
  const setOrAddKey = (key, valueXml) => {
    const keyRegex = new RegExp(
      `<key>${key}</key>\\s*(?:<(?:true|false)\\s*/>|<(string|array|dict)>[\\s\\S]*?</\\1>)`,
      'm'
    );
    const entry = `<key>${key}</key>\n\t${valueXml}`;
    if (keyRegex.test(plist)) {
      plist = plist.replace(keyRegex, entry);
    } else {
      plist = plist.replace(/<\/dict>\s*<\/plist>/m, `\t${entry}\n</dict>\n</plist>`);
    }
  };

  setOrAddKey('CFBundleDisplayName', '<string>LEGO Builder 3D</string>');
  setOrAddKey('UIStatusBarHidden', '<true/>');
  setOrAddKey('UIViewControllerBasedStatusBarAppearance', '<false/>');
  setOrAddKey('UIRequiresFullScreen', '<true/>');
  setOrAddKey('UIFileSharingEnabled', '<true/>');
  setOrAddKey('LSSupportsOpeningDocumentsInPlace', '<true/>');
  setOrAddKey('NSPhotoLibraryUsageDescription', '<string>Cho phép chọn ảnh để tạo hình mẫu LEGO 3D</string>');
  setOrAddKey('NSPhotoLibraryAddUsageDescription', '<string>Cho phép lưu ảnh chụp mô hình LEGO 3D</string>');
  setOrAddKey('NSCameraUsageDescription', '<string>Cho phép chụp ảnh để tạo hình mẫu LEGO 3D</string>');

  fs.writeFileSync(infoPlistPath, plist, 'utf8');
  console.log('Patched Info.plist for fullscreen & iOS file/photo access.');
}
