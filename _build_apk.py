# -*- coding: utf-8 -*-
"""Build a minimal WebView APK for the offline seat-finder HTML, without Gradle.

Steps: patch asset HTML (add Android JS bridge) -> javac -> d8 -> aapt2
compile/link -> javac R.java -> d8 -> zip -> zipalign -> apksigner.
Produces a debug-signed, sideloadable APK (~few hundred KB).
"""
import os, sys, subprocess, shutil, zipfile, glob

ROOT = os.path.dirname(os.path.abspath(__file__))
SDK = r"C:\Users\yeguang\DSH\android-sdk"
BT = os.path.join(SDK, "build-tools", "35.0.0")
JAVA_BIN = r"C:\Program Files\Java\jdk-25.0.2\bin"
AAPT2 = os.path.join(BT, "aapt2.exe")
D8 = os.path.join(BT, "d8.bat")
ZIPALIGN = os.path.join(BT, "zipalign.exe")
APKSIGNER = os.path.join(BT, "apksigner.bat")
JAVAC = os.path.join(JAVA_BIN, "javac.exe")
KEYTOOL = os.path.join(JAVA_BIN, "keytool.exe")
ANDROID_JAR = os.path.join(SDK, "platforms", "android-35", "android.jar")

BUILD = os.path.join(ROOT, "_apkbuild")
OUT_APK = os.path.join(ROOT, "教室座位图.apk")
MIN_SDK = 21

def run(cmd, **kw):
    print("+", " ".join('"%s"' % c if " " in c else c for c in cmd), flush=True)
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8",
                       errors="replace", cwd=kw.get("cwd", ROOT))
    if r.returncode != 0:
        print((r.stdout + r.stderr)[-4000:], flush=True)
        sys.exit("FAILED: " + " ".join(cmd))
    return (r.stdout + r.stderr).strip()

if os.path.isdir(BUILD):
    shutil.rmtree(BUILD)
for d in ("src/com/jiyeguang/seatfinder", "res/layout", "res/values",
          "res/mipmap-hdpi", "assets", "classes", "dex", "signed"):
    os.makedirs(os.path.join(BUILD, d), exist_ok=True)
src = os.path.join(BUILD, "src/com/jiyeguang/seatfinder")

# ---------- 1. patch the offline HTML so save/share go through the native bridge ----------
html_path = os.path.join(ROOT, "座位图-离线版.html")
with open(html_path, "r", encoding="utf-8") as f:
    html = f.read()

old_download = """function download(blob){
  var url=URL.createObjectURL(blob), a=document.createElement('a');"""
new_download = """function download(blob){
  if(window.AndroidSeat&&window.AndroidSeat.saveImage){
    var fr=new FileReader(); fr.onload=function(){ AndroidSeat.saveImage(fr.result); };
    fr.readAsDataURL(blob); return;
  }
  var url=URL.createObjectURL(blob), a=document.createElement('a');"""
assert html.count(old_download) == 1, "download() anchor not found"
html = html.replace(old_download, new_download)

old_share = """document.getElementById('shareBtn').onclick=async function(){
  if(!currentBlob) return;
  var file=new File([currentBlob],'教室座位图.png',{type:'image/png'});"""
new_share = """document.getElementById('shareBtn').onclick=async function(){
  if(!currentBlob) return;
  if(window.AndroidSeat&&window.AndroidSeat.shareImage){
    var fr2=new FileReader(); fr2.onload=function(){ AndroidSeat.shareImage(fr2.result); };
    fr2.readAsDataURL(currentBlob); return;
  }
  var file=new File([currentBlob],'教室座位图.png',{type:'image/png'});"""
assert html.count(old_share) == 1, "shareBtn anchor not found"
html = html.replace(old_share, new_share)

# the offline HTML overrides shareBtn later in a second script; patch that copy too
html = html.replace(old_share, new_share)

with open(os.path.join(BUILD, "assets", "index.html"), "w", encoding="utf-8") as f:
    f.write(html)

# ---------- 2. manifest / resources ----------
manifest = '''<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.jiyeguang.seatfinder"
    android:versionCode="1" android:versionName="1.0">
  <uses-sdk android:minSdkVersion="21" android:targetSdkVersion="35"/>
  <application android:allowBackup="true" android:label="@string/app_name"
      android:icon="@mipmap/ic_launcher" android:theme="@style/AppTheme">
    <activity android:name=".MainActivity" android:exported="true"
        android:configChanges="orientation|screenSize|keyboardHidden|screenLayout|uiMode"
        android:windowSoftInputMode="adjustResize">
      <intent-filter>
        <action android:name="android.intent.action.MAIN"/>
        <category android:name="android.intent.category.LAUNCHER"/>
      </intent-filter>
    </activity>
  </application>
</manifest>
'''
with open(os.path.join(BUILD, "AndroidManifest.xml"), "w", encoding="utf-8") as f:
    f.write(manifest)
with open(os.path.join(BUILD, "res/values/strings.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="utf-8"?><resources><string name="app_name">教室座位图</string></resources>')
with open(os.path.join(BUILD, "res/values/styles.xml"), "w", encoding="utf-8") as f:
    f.write('''<?xml version="1.0" encoding="utf-8"?><resources>
<style name="AppTheme" parent="android:Theme.Material.Light.NoActionBar">
  <item name="android:windowBackground">@android:color/white</item>
  <item name="android:statusBarColor">#2f4f43</item>
</style></resources>''')
with open(os.path.join(BUILD, "res/layout/activity_main.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="utf-8"?><WebView xmlns:android="http://schemas.android.com/apk/res/android" android:id="@+id/webview" android:layout_width="match_parent" android:layout_height="match_parent"/>')

import zlib, struct
def png_chunk(tag, data):
    c = tag + data
    return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)
def make_icon(path):
    # 48x48 自适应图标：墨绿圆角底 + 顶部讲台 + 三排座位 + 一个红色「我」标记
    S = 48
    bg = (0x2f, 0x4f, 0x43, 0xff)     # 墨绿
    board = (0xe8, 0xe2, 0xd5, 0xff)  # 讲台/黑板条
    seat = (0xcf, 0xd8, 0xd2, 0xff)   # 座位
    me = (0xe5, 0x48, 0x4d, 0xff)     # 我的标记（红）
    px = [[(0, 0, 0, 0) for _ in range(S)] for _ in range(S)]
    def rounded(x, y, r):
        # 圆角矩形底的像素判定（半径 r）
        for cy in range(r + 1):
            for cx in range(r + 1):
                if cx * cx + cy * cy <= r * r:
                    for sx, sy in ((x + cx, y + cy), (x + (S - 1 - 2 * r) - cx, y + cy),
                                   (x + cx, y + (S - 1 - 2 * r) - cy), (x + (S - 1 - 2 * r) - cx, y + (S - 1 - 2 * r) - cy)):
                        if 0 <= sx < S and 0 <= sy < S: px[sy][sx] = bg
        for yy in range(y + r, y + S - 2 * r + r):
            for xx in range(x, x + S):
                if 0 <= xx < S and 0 <= yy < S: px[yy][xx] = bg
        for xx in range(x + r, x + S - 2 * r + r):
            for yy in range(y, y + S):
                if 0 <= xx < S and 0 <= yy < S: px[yy][xx] = bg
    def rect(x0, y0, w, h, color):
        for yy in range(max(0, y0), min(S, y0 + h)):
            for xx in range(max(0, x0), min(S, x0 + w)):
                px[yy][xx] = color
    def disc(cx, cy, r, color):
        for yy in range(max(0, cy - r), min(S, cy + r + 1)):
            for xx in range(max(0, cx - r), min(S, cx + r + 1)):
                if (xx - cx) ** 2 + (yy - cy) ** 2 <= r * r: px[yy][xx] = color
    rounded(0, 0, 10)
    rect(10, 8, 28, 4, board)                         # 顶部讲台
    for yy in (17, 26, 35):                            # 三排座位
        for xx in (10, 21, 32):
            rect(xx, yy, 6, 6, seat)
    disc(24, 38, 4, me)                                # 我的红点
    raw = b"".join(b"\x00" + bytes(v for p in row for v in p) for row in px)
    data = (b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", struct.pack(">IIBBBBB", S, S, 8, 6, 0, 0, 0))
            + png_chunk(b"IDAT", zlib.compress(raw)) + png_chunk(b"IEND", b""))
    with open(path, "wb") as f: f.write(data)
make_icon(os.path.join(BUILD, "res/mipmap-hdpi/ic_launcher.png"))

# ---------- 3. Java ----------
java = r'''package com.jiyeguang.seatfinder;
import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.os.Environment;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import android.net.Uri;
import android.content.ContentValues;
import android.content.Intent;
import android.provider.MediaStore;
import android.util.Base64;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Locale;
import java.util.Date;

public class MainActivity extends Activity {
    private WebView wv;

    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        wv = (WebView) findViewById(R.id.webview);
        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        wv.addJavascriptInterface(new Bridge(), "AndroidSeat");
        wv.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url){
                if (url.startsWith("http") || url.startsWith("https")) return true;
                return false;
            }
        });
        wv.setWebChromeClient(new WebChromeClient(){
            @Override public void onReceivedTitle(WebView v, String t){ setTitle(t); }
        });
        wv.loadUrl("file:///android_asset/index.html");
    }

    @Override public void onBackPressed() {
        if (wv.canGoBack()) wv.goBack(); else super.onBackPressed();
    }

    private Uri saveToGallery(String dataUrl) {
        try {
            int comma = dataUrl.indexOf(',');
            byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
            String name = "教室座位图-" + new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.getDefault()).format(new Date()) + ".png";
            ContentValues values = new ContentValues();
            values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
            values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
            if (Build.VERSION.SDK_INT >= 29) {
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/SeatFinder");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);
            }
            Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) return null;
            OutputStream os = getContentResolver().openOutputStream(uri);
            if (os == null) return null;
            os.write(bytes); os.flush(); os.close();
            if (Build.VERSION.SDK_INT >= 29) {
                values.clear(); values.put(MediaStore.Images.Media.IS_PENDING, 0);
                getContentResolver().update(uri, values, null, null);
            }
            return uri;
        } catch (Exception e) {
            return null;
        }
    }

    private class Bridge {
        @JavascriptInterface public void saveImage(final String dataUrl) {
            runOnUiThread(new Runnable(){ public void run() {
                Uri uri = saveToGallery(dataUrl);
                Toast.makeText(MainActivity.this, uri != null ? "已保存到相册 / SeatFinder 文件夹" : "保存失败", Toast.LENGTH_SHORT).show();
            }});
        }
        @JavascriptInterface public void shareImage(final String dataUrl) {
            runOnUiThread(new Runnable(){ public void run() {
                Uri uri = saveToGallery(dataUrl);
                if (uri == null) { Toast.makeText(MainActivity.this, "图片生成失败", Toast.LENGTH_SHORT).show(); return; }
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("image/png");
                intent.putExtra(Intent.EXTRA_STREAM, uri);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(intent, "分享座位图到"));
            }});
        }
    }
}
'''
with open(os.path.join(src, "MainActivity.java"), "w", encoding="utf-8") as f:
    f.write(java)

# ---------- 4. build ----------
compiled = os.path.join(BUILD, "compiled.flata")
run([AAPT2, "compile", "-o", compiled,
     os.path.join(BUILD, "res", "values", "strings.xml"),
     os.path.join(BUILD, "res", "values", "styles.xml"),
     os.path.join(BUILD, "res", "layout", "activity_main.xml"),
     os.path.join(BUILD, "res", "mipmap-hdpi", "ic_launcher.png")])

base_apk = os.path.join(BUILD, "base.apk")
run([AAPT2, "link", "-o", base_apk, "-I", ANDROID_JAR,
     "--manifest", os.path.join(BUILD, "AndroidManifest.xml"),
     "--java", os.path.join(BUILD, "src"),
     "-A", os.path.join(BUILD, "assets"),
     compiled])

rjava = os.path.join(BUILD, "src/com/jiyeguang/seatfinder/R.java")
if not os.path.exists(rjava): sys.exit("R.java not generated")
classes = os.path.join(BUILD, "classes")
run([JAVAC, "-source", "8", "-target", "8", "-classpath", ANDROID_JAR,
     "-d", classes, rjava, os.path.join(src, "MainActivity.java")])

dex_dir = os.path.join(BUILD, "dex")
run([D8, "--lib", ANDROID_JAR, "--min-api", str(MIN_SDK),
     "--output", dex_dir] + glob.glob(os.path.join(classes, "**/*.class"), recursive=True))

unsigned = os.path.join(BUILD, "unsigned.apk")
with zipfile.ZipFile(base_apk) as zin, zipfile.ZipFile(unsigned, "w", zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist(): zout.writestr(item, zin.read(item.filename))
    for f in glob.glob(os.path.join(dex_dir, "*.dex")): zout.write(f, os.path.basename(f))

aligned = os.path.join(BUILD, "aligned.apk")
run([ZIPALIGN, "-f", "-p", "4", unsigned, aligned])

ks = os.path.join(BUILD, "debug.jks")
if not os.path.exists(ks):
    run([KEYTOOL, "-genkeypair", "-v", "-keystore", ks, "-alias", "seatfinder",
         "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000",
         "-storepass", "android", "-keypass", "android",
         "-dname", "CN=SeatFinder, OU=Student, O=SeatFinder, L=China, C=CN"])
run([APKSIGNER, "sign", "--ks", ks, "--ks-key-alias", "seatfinder",
     "--ks-pass", "pass:android", "--key-pass", "pass:android",
     "--v1-signing-enabled", "true", "--v2-signing-enabled", "true",
     "--out", OUT_APK, aligned])
print("VERIFY:", run([APKSIGNER, "verify", "--print-certs", OUT_APK])[:500])
print("APK:", OUT_APK, os.path.getsize(OUT_APK), "bytes")
