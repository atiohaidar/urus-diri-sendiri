#!/bin/bash
# Susun UrusDiri.ipa tanpa tanda tangan. Butuh macOS dengan Xcode 26 ke atas.
# Tanda tangannya dipasang Sideloadly atau SideStore saat dipasang ke iPad.
set -euo pipefail
cd "$(dirname "$0")"

keluar="$PWD/build"
rm -rf "$keluar"
app="$keluar/Payload/UrusDiri.app"
mkdir -p "$app" "$keluar/uji" "$keluar/Aset.xcassets/AppIcon.appiconset"

# Uji hitungan Maghrib dan teks, dijalankan di Mac-nya sendiri.
xcrun --sdk macosx swiftc -swift-version 5 -o "$keluar/uji/uji" \
    Sumber/Matahari.swift Sumber/Kota.swift Sumber/Rencana.swift Sumber/Titipan.swift uji/main.swift
"$keluar/uji/uji"

sdk="$(xcrun --sdk iphoneos --show-sdk-path)"
xcrun --sdk iphoneos swiftc -swift-version 5 -parse-as-library -O -module-name UrusDiri \
    -target arm64-apple-ios17.0 -sdk "$sdk" \
    -Xlinker -weak_framework -Xlinker AlarmKit \
    -o "$app/UrusDiri" Sumber/*.swift

cp Info.plist "$app/Info.plist"

# Ikon diambil dari ikon web.
sips -z 1024 1024 ../public/ikon-512.png --out "$keluar/Aset.xcassets/AppIcon.appiconset/ikon.png" >/dev/null
cat > "$keluar/Aset.xcassets/AppIcon.appiconset/Contents.json" <<'JSON'
{"images":[{"filename":"ikon.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}
JSON
xcrun actool "$keluar/Aset.xcassets" --compile "$app" --platform iphoneos --minimum-deployment-target 17.0 \
    --app-icon AppIcon --target-device iphone --target-device ipad \
    --output-partial-info-plist "$keluar/ikon.plist" >/dev/null
/usr/libexec/PlistBuddy -c "Merge $keluar/ikon.plist" "$app/Info.plist"
plutil -convert binary1 "$app/Info.plist"

(cd "$keluar" && zip -qry UrusDiri.ipa Payload)
echo "Jadi: $keluar/UrusDiri.ipa"
