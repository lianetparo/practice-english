use std::io::{Read,Write};
fn main(){
 let mut data=Vec::new();std::io::stdin().read_to_end(&mut data).unwrap();
 let args:Vec<_>=std::env::args().collect();
 if args.len()!=4{std::process::exit(2)}
 match practice_english::dispatch(std::path::Path::new(&args[1]),&args[2],&args[3],&data){
 Ok(v)=>std::io::stdout().write_all(&v).unwrap(),Err(e)=>{eprintln!("{e}");std::process::exit(1)}
 }
}
