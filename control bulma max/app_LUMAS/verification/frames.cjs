// Run from a terminal with ADB in PATH. This only reads frame stats from the app.
// Measure after the same sequence of taps and swipes on each build.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const [appId, label] = process.argv.slice(2);
if (!appId || !/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(appId) ||
    !label || !/^[a-zA-Z0-9_-]{1,40}$/.test(label)) {
  console.error('Cách dùng: node verification/frames.cjs <applicationId> <webview-hoac-native>');
  process.exit(1);
}
try {
  const result = execFileSync('adb',['shell','dumpsys','gfxinfo',appId,'framestats'],
    {encoding:'utf8',timeout:20000,maxBuffer:16*1024*1024});
  if (!/Total frames rendered|IntendedVsync|Janky frames/i.test(result))
    throw Error('Không tìm thấy dữ liệu khung hình. Kiểm tra applicationId và mở màn điều khiển.');
  const dest=path.resolve('bulma-'+label+'-'+Date.now()+'.txt');
  fs.writeFileSync(dest,result,{flag:'wx'});
  const rows=result.split(/\r?\n/).filter(line=>/Total frames rendered|Janky frames|\d+th percentile/i.test(line));
  if(rows.length)console.log(rows.join('\n'));
  console.log('Đã lưu '+dest);
  console.log('Đây là thống kê khung hình của tiến trình. Dùng System Trace để đo từ lúc chạm đến lúc thấy phản hồi.');
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
