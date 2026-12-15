use std::{fs,path::{Path,PathBuf},io::Write,process::{Command,Stdio},sync::atomic::{AtomicU64,Ordering}};
type R=Result<Vec<u8>,String>;
// Release bundles resolve helpers relative to the signed app, never the lesson directory.
fn runtime() -> Option<PathBuf> {
    let path = std::env::current_exe().ok()?;
    let parent = path.parent()?;
    #[cfg(target_os="macos")]
    let parent = parent.parent()?.join("Resources");
    Some(parent.join("runtime"))
}
fn helper(name: &str) -> Option<PathBuf> {
    let path = runtime()?.join(format!("{name}{}", std::env::consts::EXE_SUFFIX));
    path.is_file().then_some(path)
}
// Only opt in for a local development build with a dedicated Python environment.
fn local_speech() -> Option<PathBuf> {
    let python = std::env::var_os("PE_SPEECH_PYTHON").map(PathBuf::from)
        .or_else(|| option_env!("PE_LOCAL_PYTHON").map(PathBuf::from))
        .or_else(|| {
            let exe = std::env::current_exe().ok()?;
            if exe.file_name()? != "practice-english" { return None; }
            Some(exe.parent()?.parent()?.join("speech/bin/python"))
        })?;
    (python.is_absolute() && python.is_file()).then_some(python)
}
fn run(exe:&str,args:&[&str],dir:&Path,input:&[u8])->R{
 let mut cmd = Command::new(helper(exe).unwrap_or_else(|| PathBuf::from(exe)));
 #[cfg(windows)] {
     use std::os::windows::process::CommandExt;
     cmd.creation_flags(0x08000000);
 }
 if exe=="yt-dlp" {
     if let Some(p)=helper("deno"){
         cmd.arg("--js-runtimes").arg(format!("deno:{}",p.display()));
     }
     if let Some(p)=runtime().filter(|p| p.is_dir()) { cmd.arg("--ffmpeg-location").arg(p); }
 }
 let mut c=cmd.args(args).current_dir(dir).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().map_err(|e|match (exe,e.kind()) {
     ("whisper-cli",std::io::ErrorKind::NotFound) => "未找到 whisper-cli。Mac 本地版请运行 Install-Small-en.command，或同时导入对应的 SRT/VTT 字幕。".to_string(),
     _ => format!("{exe}: {e}")
 })?;
 let mut pipe=c.stdin.take().unwrap();
 let data=input.to_vec();
 let writer=std::thread::spawn(move||pipe.write_all(&data));
 let o=c.wait_with_output().map_err(|e|e.to_string())?;
 let result=writer.join().map_err(|_|"input")?;
 if !o.status.success(){return Err(format!("{exe}: {}",String::from_utf8_lossy(&o.stderr).chars().take(480).collect::<String>()))}
 result.map_err(|e|e.to_string())?;
 Ok(o.stdout)
}
fn safe(s:&str)->bool{!s.is_empty()&&s.len()<96&&s.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-')}
fn db(dir:&Path,sql:&str)->R{
 run("sqlite3",&["-batch","-bail","-init",if cfg!(windows){"NUL"}else{"/dev/null"},"study.sqlite"],dir,format!(".timeout 5000\nCREATE TABLE IF NOT EXISTS store(k TEXT PRIMARY KEY,v TEXT NOT NULL);\n{sql}\n").as_bytes())
}
static NEXT:AtomicU64=AtomicU64::new(0);
struct Temp(PathBuf);
impl Drop for Temp{fn drop(&mut self){let _=fs::remove_dir_all(&self.0);}}
fn io(e:std::io::Error)->String{e.to_string()}
fn text(b:&[u8])->Result<&str,String>{std::str::from_utf8(b).map_err(|_|"UTF-8".into())}
pub fn dispatch(dir:&Path,op:&str,key:&str,data:&[u8])->R{
 fs::create_dir_all(dir).map_err(io)?;
 if !safe(key){return Err("Invalid key".into())}
 let asset=dir.join(format!("{key}.bin"));
 match op{
 "read"=>return db(dir,&format!("SELECT v FROM store WHERE k='{key}';")),
 "write"=>{let s=text(data)?;if s.contains(['\r','\n','\0']){return Err("Invalid state".into())}
 return db(dir,&format!("INSERT OR REPLACE INTO store VALUES('{key}','{}');",s.replace('\'',"''")))},
 "put"=>{let tmp=dir.join(format!("{key}.part"));fs::write(&tmp,data).map_err(io)?;fs::rename(tmp,asset).map_err(io)?;return Ok(vec![])},
 "get"=>return fs::read(asset).map_err(io),
 "delete"=>{if asset.exists(){fs::remove_file(asset).map_err(io)?}return Ok(vec![])},
 "translate"|"microsoft"|"fallback"=>{let sentence=text(data)?;if sentence.len()>1500{return Err("Text too long".into())}
 if op=="microsoft" {
     // Edge issues a short-lived bearer token. Keep it out of argv, storage and the UI.
     let raw=run("curl",&["-q","-fsS","--connect-timeout","3","--max-time","5",
         "https://edge.microsoft.com/translate/auth"],dir,&[])?;
     let token=text(&raw)?.trim();
     if token.is_empty() || token.len()>16384 || !token.bytes().all(|b|b.is_ascii_alphanumeric() || b"-._~+/=".contains(&b)){
         return Err("Invalid Microsoft translation response".into())
     }
     let body=serde_json::json!([{"Text":sentence}]).to_string();
     return run("curl",&["-q","-fsS","--connect-timeout","3","--max-time","7",
         "-H","@-","-H","Content-Type: application/json; charset=UTF-8","--data-raw",&body,
         "https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&from=en&to=zh-Hans"],
         dir,format!("Authorization: Bearer {token}\n").as_bytes())
 }
 let url=if op=="translate"{"https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t"}else{"https://api.mymemory.translated.net/get?langpair=en%7Czh-CN"};
 return run("curl",&["-q","-fsS","--connect-timeout","2","--max-time","5","-G","--data-urlencode","q@-",url],dir,data)},
 _=>()
 }
 let tmp=Temp(dir.join(format!("work-{}-{}",std::process::id(),NEXT.fetch_add(1,Ordering::Relaxed))));
 let d=&tmp.0;fs::create_dir(d).map_err(io)?;
 if matches!(op,"pdf"|"docx") && helper("pe-document").is_some() {
    return run("pe-document",&[op],d,data)
 }
 match op{
 "pdf"=>run("pdftotext",&["-enc","UTF-8","-","-"],d,data),
 "docx"=>{fs::write(d.join("input.docx"),data).map_err(io)?;run("unzip",&["-p","input.docx","word/document.xml"],d,&[])},
 "doc" if cfg!(target_os="macos")=>run("textutil",&["-convert","txt","-format","doc","-stdin","-stdout"],d,data),
 "online"=>{
 let url=text(data)?;
 let host=url.strip_prefix("https://").and_then(|s|s.split('/').next()).unwrap_or_default();
 if !["youtube.com","youtu.be","bilibili.com","b23.tv","x.com","twitter.com"].iter().any(|h|host==*h||host.ends_with(&format!(".{h}"))){return Err("Unsupported URL".into())}
 run("yt-dlp",&["--ignore-config","--no-playlist","--max-filesize","120M","--socket-timeout","15","-f","bestaudio/best","--write-subs","--write-auto-subs","--sub-langs","en,en-orig,en-US","--sub-format","vtt","-o","clip.%(ext)s","--",url],d,&[])?;
 let mut subs=vec![];let mut media=None;
 for item in fs::read_dir(d).map_err(io)?{let path=item.map_err(io)?.path();match path.extension().and_then(|s|s.to_str()){Some("vtt")=>subs=fs::read(path).map_err(io)?,Some("mp4"|"m4a"|"webm"|"ogg"|"mp3"|"opus"|"mkv")=>media=Some(path),_=>()}}
 let file=media.ok_or("No audio")?;
 let mut out=(subs.len() as u32).to_le_bytes().to_vec();out.extend(subs);out.extend(convert(d,file.to_str().ok_or("path")?)?);Ok(out)
 },
 "audio"|"recognize"=>{
 fs::write(d.join("input"),data).map_err(io)?;
 if op=="audio"{return convert(d,"input")}
 let model=std::env::var_os("PE_MODEL").map(PathBuf::from)
    .or_else(||runtime().map(|p|p.join("ggml-small.en.bin")).filter(|p|p.is_file()))
    .unwrap_or_else(|| std::env::var_os("HOME").map(PathBuf::from)
    .map(|h|h.join(".practice-english/ggml-small.en.bin")).filter(|p|p.is_file())
    .unwrap_or(dir.join("ggml-small.en.bin")));
 let native = helper("whisper-cli").is_some() || std::env::var_os("PATH")
     .is_some_and(|paths| std::env::split_paths(&paths).any(|p| p.is_absolute() && p.join(format!("whisper-cli{}",std::env::consts::EXE_SUFFIX)).is_file()));
 let fallback = if !native { local_speech() } else { None };
 if fallback.is_none() && !model.is_file(){return Err(format!("缺少 Whisper Small.en 模型：{}",model.display()))}
 run("ffmpeg",&["-nostdin","-v","error","-protocol_whitelist","file,pipe","-format_whitelist","mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,wav,mp3,ogg,flac,aac,avi,mpeg,mpegts,aiff,asf,m4a","-i","input","-vn","-ar","16000","-ac","1","speech.wav"],d,&[])?;
 if let Some(python) = fallback {
     return run(python.to_str().ok_or("Python path")?, &["-I","-c",include_str!("offline_speech.py")],d,&[])
         .map_err(|e|format!("本地 Base.en 转写失败，请运行 Install-Small-en.command 恢复 Small.en。{e}"));
 }
 run("whisper-cli",&["-m",model.to_str().ok_or("model")?,"-l","en","-f","speech.wav","-ovtt","-of","transcript"],d,&[])?;
 fs::read(d.join("transcript.vtt")).map_err(io)
 },
 _=>Err("Unknown operation".into())
 }
}
pub fn check_bundle() -> Result<(),String> {
    let d = Temp(std::env::temp_dir().join(format!("pe-check-tools-{}",std::process::id())));
    fs::create_dir(&d.0).map_err(io)?;
    for exe in ["ffmpeg","whisper-cli","yt-dlp","pe-document","deno"] {
        if helper(exe).is_none(){return Err(format!("Missing {exe}"))}
    }
    if cfg!(windows) && helper("sqlite3").is_none(){return Err("Missing SQLite".into())}
    if !runtime().unwrap().join("ggml-small.en.bin").is_file(){return Err("Missing model".into())}
    run("yt-dlp",&["--ignore-config","--version"],&d.0,&[])?;
    run("deno",&["--version"],&d.0,&[])?;
    run("pe-document",&["self-test"],&d.0,&[])?;
    let silent = run("ffmpeg",&["-v","error","-f","lavfi","-i","anullsrc=r=16000:cl=mono","-t","1","-f","wav","pipe:1"],&d.0,&[])?;
    dispatch(&d.0,"audio","test",&silent)?;
    dispatch(&d.0,"recognize","test",&silent)?;
    Ok(())
}
fn convert(d:&Path,input:&str)->R{run("ffmpeg",&["-nostdin","-v","error","-protocol_whitelist","file,pipe","-format_whitelist","mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,wav,mp3,ogg,flac,aac,avi,mpeg,mpegts,aiff,asf,m4a","-i",input,"-vn","-ac","1","-ar","24000","-b:a","64k","-f","mp3","pipe:1"],d,&[])}
#[cfg(test)]mod tests{
 use super::*;
 #[test]fn roundtrip(){let t=Temp(std::env::temp_dir().join(format!("pe-test-{}",std::process::id())));let d=&t.0;
 assert!(dispatch(d,"get","../private",&[]).is_err());
 assert!(dispatch(d,"online","a",b"https://youtube.com.evil.invalid/").is_err());
 let v=b"{\"x\":\"I'm here\"}";dispatch(d,"write","state",v).unwrap();assert_eq!(dispatch(d,"read","state",&[]).unwrap().trim_ascii(),v);
 dispatch(d,"put","lesson",v).unwrap();assert_eq!(dispatch(d,"get","lesson",&[]).unwrap(),v);
 dispatch(d,"delete","lesson",&[]).unwrap();assert!(dispatch(d,"get","lesson",&[]).is_err());
 let wav=run("ffmpeg",&["-v","error","-f","lavfi","-i","sine=duration=1","-f","wav","pipe:1"],d,&[]).unwrap();assert!(dispatch(d,"audio","x",&wav).unwrap().len()>1000);
 }}
