import fs from "node:fs";
const read = (name) => fs.readFileSync("web/" + name, "utf8");
fs.writeFileSync(
  "Practice-English.html",
  read("index.html")
    .replace(
      '<link rel="stylesheet" href="style.css">',
      () => "<style>" + read("style.css") + "</style>",
    )
    .replace(
      '<script src="app.js"></script>',
      () => "<script>" + read("app.js") + "</script>",
    ),
);
