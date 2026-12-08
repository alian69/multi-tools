/* Tool catalogue. All ordinary tools execute locally in the browser. */
window.TOOLS = [
  // Original toolkit
  {id:"calculator",name:"Calculator",category:"Math",emoji:"🧮",desc:"Calculate expressions safely.",keywords:"calculator calculate math arithmetic expression",popular:true},
  {id:"percentage",name:"Percentage calculator",category:"Math",emoji:"％",desc:"Find percentages and percentage changes.",keywords:"percentage percent % of discount increase decrease",popular:true},
  {id:"converter",name:"Unit converter",category:"General",emoji:"⚖️",desc:"Convert common units.",keywords:"unit converter convert length weight temperature",popular:true},
  {id:"words",name:"Word counter",category:"Text",emoji:"📝",desc:"Count words, characters and lines.",keywords:"word counter characters text count",popular:true},
  {id:"compare",name:"Text comparison",category:"Text",emoji:"🔎",desc:"Compare two text blocks.",keywords:"compare diff comparison text files",popular:true},
  {id:"json",name:"JSON formatter",category:"Developer",emoji:"{ }",desc:"Format and validate JSON.",keywords:"json formatter format validate pretty",popular:true},
  {id:"base64",name:"Base64",category:"Developer",emoji:"🔐",desc:"Encode or decode Base64 text.",keywords:"base64 encode decode",popular:true},
  {id:"password",name:"Password generator",category:"General",emoji:"🔑",desc:"Generate random passwords locally.",keywords:"password generator secure random",popular:true},
  {id:"image-resize",name:"Image resizer",category:"Image",emoji:"🖼️",desc:"Resize an image in your browser.",keywords:"image resize scale dimensions",popular:true},
  {id:"image-compress",name:"Image compressor",category:"Image",emoji:"🗜️",desc:"Reduce image size with browser encoding.",keywords:"image compress compression reduce size",popular:true},
  {id:"case",name:"Case converter",category:"Text",emoji:"Aa",desc:"Change text case.",keywords:"case uppercase lowercase title text",popular:false},
  {id:"clean",name:"Text cleaner",category:"Text",emoji:"🧹",desc:"Trim spaces and remove blank lines.",keywords:"clean text trim whitespace blank lines",popular:false},
  {id:"random",name:"Random number",category:"General",emoji:"🎲",desc:"Pick a random number in a range.",keywords:"random number dice",popular:false},
  {id:"date",name:"Date calculator",category:"General",emoji:"📅",desc:"Calculate days between dates.",keywords:"date days between date calculator",popular:false},
  {id:"average",name:"Average calculator",category:"Math",emoji:"📊",desc:"Calculate average, min and max.",keywords:"average mean statistics",popular:false},
  {id:"color",name:"Color picker & maker",category:"Developer",emoji:"🎨",desc:"Choose a custom colour and inspect HEX, RGB, RGBA and HSL values.",keywords:"color colour picker maker choose custom hex rgb rgba hsl palette",popular:true},
  {id:"url",name:"URL encoder",category:"Developer",emoji:"🔗",desc:"Encode and decode URL text.",keywords:"url encode decode percent",popular:false},
  {id:"timestamp",name:"Timestamp converter",category:"Developer",emoji:"⏱️",desc:"Convert Unix timestamps and dates.",keywords:"timestamp unix time date",popular:false},
  {id:"notes",name:"Notes",category:"Productivity",emoji:"📒",desc:"Keep a note saved on this device.",keywords:"notes note memo",popular:false},
  {id:"todo",name:"To-do list",category:"Productivity",emoji:"☑️",desc:"Manage a simple local task list.",keywords:"todo checklist task tasks list",popular:false},
  {id:"pomodoro",name:"Pomodoro timer",category:"Productivity",emoji:"🍅",desc:"25-minute focus timer.",keywords:"pomodoro focus timer",popular:false},
  {id:"lorem",name:"Lorem Ipsum",category:"Text",emoji:"📃",desc:"Generate placeholder text.",keywords:"lorem ipsum placeholder",popular:false},
  {id:"fileinfo",name:"File information",category:"Files",emoji:"📁",desc:"Inspect file name, type and size.",keywords:"file info file information size",popular:false},
  {id:"qr",name:"QR code generator",category:"General",emoji:"📱",desc:"Generate a downloadable QR code locally.",keywords:"qr code barcode generate link text",popular:true},
  {id:"hash",name:"Hash generator",category:"Developer",emoji:"🛡️",desc:"Compute SHA-256, SHA-384 and SHA-512 hashes.",keywords:"hash sha256 sha512 checksum crypto digest",popular:false},
  {id:"uuid",name:"UUID generator",category:"Developer",emoji:"🆔",desc:"Generate standard v4 UUIDs locally.",keywords:"uuid guid v4 unique id generator",popular:false},
  {id:"jwt",name:"JWT decoder",category:"Developer",emoji:"🪙",desc:"Inspect JWT header and payload safely.",keywords:"jwt token decode json web token",popular:false},
  {id:"regex",name:"Regex tester",category:"Developer",emoji:"🧩",desc:"Test regular expressions with match highlights.",keywords:"regex regular expression match test pattern",popular:false},
  {id:"image-convert",name:"Image converter",category:"Image",emoji:"🔄",desc:"Convert images between PNG, JPEG and WebP.",keywords:"image convert png jpg jpeg webp format",popular:false},
  {id:"image-filters",name:"Image filters & rotate",category:"Image",emoji:"✨",desc:"Rotate, flip, grayscale, or adjust brightness.",keywords:"image filter rotate flip grayscale brightness",popular:false},
  {id:"slug",name:"Slug generator",category:"Text",emoji:"🔗",desc:"Turn titles into clean URL slugs.",keywords:"slug url permalink kebab case",popular:false},
  {id:"dedupe",name:"Duplicate line remover",category:"Text",emoji:"✂️",desc:"Remove duplicate lines and sort text.",keywords:"duplicate lines remove sort unique list",popular:false},
  {id:"bmi",name:"BMI calculator",category:"Math",emoji:"🏃",desc:"Calculate Body Mass Index.",keywords:"bmi body mass index health weight height",popular:false},
  {id:"tip",name:"Tip & bill splitter",category:"Math",emoji:"🧾",desc:"Split bills and calculate tips per person.",keywords:"tip split bill restaurant calculator",popular:false},
  {id:"stopwatch",name:"Stopwatch & laps",category:"Productivity",emoji:"⏱️",desc:"Track elapsed time and record laps.",keywords:"stopwatch timer lap chrono",popular:false},
  {id:"wheel",name:"Decision wheel",category:"General",emoji:"🎡",desc:"Pick a random option from your list.",keywords:"decision random picker choice wheel spinner",popular:false},

  // Language and image tools
  {id:"bhasabot",name:"BhasaBot",category:"Text",emoji:"🌐",desc:"Translate Bangla and English; catch spelling and grammar mistakes.",keywords:"bhasabot bangla bengali english translate translation grammar spelling typo proofread correct sentence meaning language",popular:true},
  {id:"image-resolution",name:"Image resolution changer",category:"Image",emoji:"📐",desc:"Resample an image to exact width and height without cropping.",keywords:"image resolution resize dimensions pixels scale exact 192 512 icon change photo picture",popular:true},
  {id:"icon-maker",name:"Icon-192 & Icon-512 maker",category:"Image",emoji:"📲",desc:"Create exact 192×192 and 512×512 app icons with no crop.",keywords:"pwa app icon icon192 icon512 favicon launcher resolution resize square contain transparent background",popular:true},
  {id:"image-info",name:"Image dimension inspector",category:"Image",emoji:"🧾",desc:"Read image dimensions, format and file size.",keywords:"image metadata dimensions resolution pixels width height photo inspect",popular:false},
  {id:"image-data-url",name:"Image to data URL",category:"Image",emoji:"🔡",desc:"Encode an image as a Base64 data URL.",keywords:"image base64 data uri encode embed",popular:false},
  {id:"data-url-image",name:"Data URL to image",category:"Image",emoji:"🖼️",desc:"Decode a data URL and save it as an image.",keywords:"base64 data url decode image png jpg download",popular:false},
  {id:"favicon-maker",name:"Favicon maker",category:"Image",emoji:"🌟",desc:"Create a 32×32 or 48×48 PNG favicon from an image.",keywords:"favicon website tab icon browser png 32 48 generate",popular:false},
  {id:"image-watermark",name:"Image watermark",category:"Image",emoji:"©️",desc:"Add a text watermark to an image locally.",keywords:"image watermark copyright text overlay stamp photo",popular:false},
  {id:"palette-image",name:"Image colour palette",category:"Image",emoji:"🎨",desc:"Extract common colours from an image.",keywords:"image color colour palette picker extract photo",popular:false},
  {id:"image-aspect-ratio",name:"Image aspect ratio checker",category:"Image",emoji:"↔️",desc:"Find image dimensions and aspect ratio.",keywords:"image aspect ratio dimensions ratio portrait landscape square",popular:false},

  // Text tools
  {id:"text-reverse",name:"Text reverser",category:"Text",emoji:"↔️",desc:"Reverse characters or the order of words.",keywords:"reverse flip backwards text words",popular:false},
  {id:"reading-time",name:"Reading time estimator",category:"Text",emoji:"📖",desc:"Estimate reading time from word count.",keywords:"reading read time words minutes speech",popular:false},
  {id:"word-frequency",name:"Word frequency counter",category:"Text",emoji:"📊",desc:"Rank the most frequent words in a text.",keywords:"word frequency repeated words count vocabulary",popular:false},
  {id:"sort-lines",name:"Line sorter",category:"Text",emoji:"↕️",desc:"Sort lines alphabetically or numerically.",keywords:"sort order alphabetic alphabetical lines list ascending descending",popular:false},
  {id:"line-numbers",name:"Line number adder",category:"Text",emoji:"🔢",desc:"Add line numbers to a text block.",keywords:"number lines line numbering code",popular:false},
  {id:"remove-line-breaks",name:"Line break remover",category:"Text",emoji:"↩️",desc:"Join wrapped lines into clean paragraphs.",keywords:"remove line break newline join lines paragraph",popular:false},
  {id:"remove-punctuation",name:"Punctuation remover",category:"Text",emoji:"❝",desc:"Remove punctuation while keeping letters and numbers.",keywords:"punctuation remove symbols marks text",popular:false},
  {id:"extract-emails",name:"Email extractor",category:"Text",emoji:"✉️",desc:"Find email addresses in pasted text.",keywords:"extract find collect email addresses regex",popular:false},
  {id:"extract-urls",name:"URL extractor",category:"Text",emoji:"🔗",desc:"Find web links in pasted text.",keywords:"extract find collect website links url",popular:false},
  {id:"extract-phones",name:"Phone number extractor",category:"Text",emoji:"📞",desc:"Find phone-like numbers in pasted text.",keywords:"extract phone mobile telephone number contact bangladesh",popular:false},
  {id:"find-replace",name:"Find and replace text",category:"Text",emoji:"🔁",desc:"Replace words or phrases in a text block.",keywords:"find replace search substitute text editor",popular:false},
  {id:"text-binary",name:"Text to binary",category:"Text",emoji:"0️⃣",desc:"Convert UTF-8 text into binary bytes.",keywords:"text binary 0 1 encode bits convert",popular:false},
  {id:"binary-text",name:"Binary to text",category:"Text",emoji:"1️⃣",desc:"Decode binary bytes into UTF-8 text.",keywords:"binary text decode bits convert 0101",popular:false},
  {id:"text-morse",name:"Text to Morse code",category:"Text",emoji:"·−",desc:"Encode letters and numbers as Morse code.",keywords:"morse dots dashes signal encode",popular:false},
  {id:"morse-text",name:"Morse code to text",category:"Text",emoji:"−·",desc:"Decode Morse code into readable text.",keywords:"morse decode dots dashes signal",popular:false},
  {id:"html-escape",name:"HTML entity encoder",category:"Developer",emoji:"&lt;",desc:"Escape HTML-sensitive characters.",keywords:"html escape encode entities less than ampersand",popular:false},
  {id:"html-unescape",name:"HTML entity decoder",category:"Developer",emoji:"&gt;",desc:"Decode common HTML entities.",keywords:"html unescape decode entities html tags",popular:false},
  {id:"markdown-html",name:"Markdown to HTML",category:"Developer",emoji:"Ⓜ️",desc:"Convert basic Markdown syntax into HTML source.",keywords:"markdown html convert headings bold links list source",popular:false},
  {id:"json-csv",name:"JSON to CSV",category:"Developer",emoji:"📋",desc:"Convert an array of JSON objects into CSV.",keywords:"json csv convert export spreadsheet excel",popular:false},
  {id:"csv-json",name:"CSV to JSON",category:"Developer",emoji:"📑",desc:"Convert CSV rows into JSON objects.",keywords:"csv json convert parse spreadsheet excel",popular:false},
  {id:"csv-viewer",name:"CSV data viewer",category:"Files",emoji:"▦",desc:"Parse and inspect pasted CSV data.",keywords:"csv viewer reader table spreadsheet data rows columns",popular:false},
  {id:"duplicate-words",name:"Duplicate word remover",category:"Text",emoji:"🧽",desc:"Remove repeated adjacent or global words.",keywords:"duplicate repeated words remove clean text",popular:false},
  {id:"blank-lines",name:"Blank line remover",category:"Text",emoji:"☷",desc:"Remove empty lines from text.",keywords:"blank empty lines remove clean",popular:false},
  {id:"text-hex",name:"Text to hexadecimal",category:"Developer",emoji:"⑯",desc:"Encode UTF-8 text as hexadecimal bytes.",keywords:"text hex hexadecimal encode bytes utf8",popular:false},
  {id:"hex-text",name:"Hexadecimal to text",category:"Developer",emoji:"🔣",desc:"Decode hexadecimal bytes into UTF-8 text.",keywords:"hex hexadecimal text decode bytes utf8",popular:false},
  {id:"unicode-inspector",name:"Unicode inspector",category:"Developer",emoji:"🔤",desc:"Inspect Unicode code points in text.",keywords:"unicode codepoint code point character inspect utf",popular:false},
  {id:"paragraph-counter",name:"Paragraph counter",category:"Text",emoji:"¶",desc:"Count paragraphs in a text block.",keywords:"paragraph counter count text blocks",popular:false},
  {id:"sentence-counter",name:"Sentence counter",category:"Text",emoji:"。",desc:"Count sentences in a text block.",keywords:"sentence counter count punctuation writing",popular:false},
  {id:"word-wrap",name:"Text line wrapper",category:"Text",emoji:"↪️",desc:"Wrap long text at a chosen character width.",keywords:"wrap line width column text formatting",popular:false},
  {id:"markdown-table",name:"Markdown table maker",category:"Developer",emoji:"▤",desc:"Turn tab- or comma-separated rows into a Markdown table.",keywords:"markdown table generator csv rows columns",popular:false},
  {id:"html-format",name:"HTML formatter",category:"Developer",emoji:"🧱",desc:"Indent and tidy basic HTML markup.",keywords:"html beautifier format pretty print code",popular:false},
  {id:"css-format",name:"CSS formatter",category:"Developer",emoji:"🎛️",desc:"Format CSS rules with readable indentation.",keywords:"css beautifier format pretty print code",popular:false},
  {id:"sql-format",name:"SQL formatter",category:"Developer",emoji:"🗃️",desc:"Format common SQL clauses onto separate lines.",keywords:"sql query formatter beautifier database code",popular:false},
  {id:"query-parser",name:"URL query parser",category:"Developer",emoji:"🔍",desc:"Parse URL query parameters into a readable list.",keywords:"url query string parameters parse search params",popular:false},
  {id:"xml-escape",name:"XML entity encoder",category:"Developer",emoji:"🧬",desc:"Escape XML special characters.",keywords:"xml escape encode entities",popular:false},
  {id:"xml-unescape",name:"XML entity decoder",category:"Developer",emoji:"🧬",desc:"Decode XML special characters.",keywords:"xml decode unescape entities",popular:false},
  {id:"css-minify",name:"CSS minifier",category:"Developer",emoji:"⚡",desc:"Remove CSS comments and unnecessary whitespace.",keywords:"css minify compress minimize stylesheet",popular:false},

  // Math and conversion tools
  {id:"base-converter",name:"Number base converter",category:"Math",emoji:"🔢",desc:"Convert numbers between bases 2 and 36.",keywords:"binary decimal hexadecimal octal base radix convert",popular:false},
  {id:"roman-numerals",name:"Roman numeral converter",category:"Math",emoji:"Ⅻ",desc:"Convert between Roman numerals and integers.",keywords:"roman numeral number convert latin",popular:false},
  {id:"prime-check",name:"Prime number checker",category:"Math",emoji:"🔬",desc:"Check whether an integer is prime.",keywords:"prime number factor divisor math",popular:false},
  {id:"factorial",name:"Factorial calculator",category:"Math",emoji:"❗",desc:"Calculate factorials using large integers.",keywords:"factorial n! combinations math",popular:false},
  {id:"gcd-lcm",name:"GCD and LCM calculator",category:"Math",emoji:"➗",desc:"Find the greatest common divisor and least common multiple.",keywords:"gcd lcm common divisor multiple math",popular:false},
  {id:"ratio",name:"Ratio simplifier",category:"Math",emoji:"⚖️",desc:"Reduce a ratio to its simplest whole-number form.",keywords:"ratio simplify proportion reduce math",popular:false},
  {id:"fraction",name:"Fraction calculator",category:"Math",emoji:"½",desc:"Add, subtract, multiply or divide fractions.",keywords:"fraction calculator numerator denominator arithmetic",popular:false},
  {id:"compound-interest",name:"Compound interest calculator",category:"Math",emoji:"📈",desc:"Calculate compound growth from rate and periods.",keywords:"compound interest principal rate years growth math",popular:false},
  {id:"loan-payment",name:"Loan payment calculator",category:"Math",emoji:"🧮",desc:"Estimate a fixed monthly payment from loan inputs.",keywords:"loan installment monthly payment amortization calculator",popular:false},
  {id:"discount",name:"Discount calculator",category:"Math",emoji:"🏷️",desc:"Calculate sale price and savings after a discount.",keywords:"discount sale price savings off percentage",popular:false},
  {id:"sales-tax",name:"Sales tax calculator",category:"Math",emoji:"🧾",desc:"Calculate tax amount and total from a rate.",keywords:"sales tax vat value added tax total price",popular:false},
  {id:"unit-price",name:"Unit price calculator",category:"Math",emoji:"⚖️",desc:"Compare cost per unit from package price and quantity.",keywords:"unit price cost per kg litre item compare",popular:false},
  {id:"grade",name:"Grade calculator",category:"Math",emoji:"🎓",desc:"Calculate total marks, percentage and a simple letter grade.",keywords:"grade marks score exam percentage result",popular:false},
  {id:"pythagorean",name:"Pythagorean calculator",category:"Math",emoji:"📐",desc:"Find a right triangle's hypotenuse from two sides.",keywords:"pythagoras pythagorean hypotenuse triangle side geometry",popular:false},
  {id:"triangle-area",name:"Triangle area calculator",category:"Math",emoji:"🔺",desc:"Calculate triangle area from base and height.",keywords:"triangle area base height geometry",popular:false},
  {id:"circle",name:"Circle calculator",category:"Math",emoji:"⭕",desc:"Calculate circle area, circumference and diameter.",keywords:"circle radius area circumference diameter geometry",popular:false},
  {id:"rectangle",name:"Rectangle calculator",category:"Math",emoji:"▭",desc:"Calculate rectangle area and perimeter.",keywords:"rectangle area perimeter length width geometry",popular:false},
  {id:"speed",name:"Speed converter",category:"General",emoji:"🚗",desc:"Convert km/h, mph and metres per second.",keywords:"speed velocity kmh mph meters per second convert",popular:false},
  {id:"data-units",name:"Data unit converter",category:"General",emoji:"💾",desc:"Convert bytes, KB, MB, GB and TB.",keywords:"data storage byte kilobyte megabyte gigabyte terabyte",popular:false},
  {id:"time-duration",name:"Time duration calculator",category:"General",emoji:"⌚",desc:"Convert hours, minutes and seconds to total duration.",keywords:"time duration hours minutes seconds convert",popular:false},

  // Date and time tools
  {id:"age",name:"Age calculator",category:"General",emoji:"🎂",desc:"Calculate age from a date of birth.",keywords:"age birthday date of birth years months days",popular:false},
  {id:"date-add",name:"Add or subtract days",category:"General",emoji:"🗓️",desc:"Move a date forward or backward by days.",keywords:"date add subtract days weeks calendar",popular:false},
  {id:"workdays",name:"Working days calculator",category:"General",emoji:"📆",desc:"Count weekdays between two dates.",keywords:"working business weekdays workdays between dates",popular:false},
  {id:"week-number",name:"ISO week number",category:"General",emoji:"🔢",desc:"Find the ISO week and weekday for a date.",keywords:"week number iso calendar date weekday",popular:false},
  {id:"timezone",name:"Time zone converter",category:"General",emoji:"🌍",desc:"View a date and time in an IANA time zone.",keywords:"timezone time zone world clock convert city",popular:false},
  {id:"countdown",name:"Countdown calculator",category:"Productivity",emoji:"⏳",desc:"See the time remaining until a target date.",keywords:"countdown time until event days hours timer",popular:false},

  // Developer, privacy and file tools
  {id:"uuid-validator",name:"UUID validator",category:"Developer",emoji:"🆔",desc:"Check whether a string is a valid UUID.",keywords:"uuid guid validate version format",popular:false},
  {id:"password-strength",name:"Password strength checker",category:"Developer",emoji:"🔐",desc:"Estimate password strength locally without saving it.",keywords:"password strength checker estimate secure entropy",popular:false},
  {id:"passphrase",name:"Passphrase generator",category:"General",emoji:"🗝️",desc:"Generate memorable random word combinations.",keywords:"passphrase password memorable random words",popular:false},
  {id:"color-contrast",name:"Colour contrast checker",category:"Developer",emoji:"◐",desc:"Check WCAG contrast ratio for two colours.",keywords:"color colour contrast accessibility wcag text background",popular:false},
  {id:"gradient",name:"CSS gradient maker",category:"Developer",emoji:"🌈",desc:"Build a CSS linear gradient from two colours.",keywords:"css gradient linear background color colour generate",popular:false},
  {id:"color-shades",name:"Colour shade generator",category:"Developer",emoji:"🎨",desc:"Generate lighter and darker shades from a HEX colour.",keywords:"color colour shade tint palette hex variants",popular:false},
  {id:"box-shadow",name:"CSS box-shadow maker",category:"Developer",emoji:"▧",desc:"Build a CSS box-shadow declaration.",keywords:"css box shadow generator blur spread offset",popular:false},
  {id:"border-radius",name:"CSS border-radius maker",category:"Developer",emoji:"▢",desc:"Build CSS border-radius declarations.",keywords:"css border radius rounded corners generator",popular:false},
  {id:"user-agent",name:"User-agent viewer",category:"Developer",emoji:"🧭",desc:"Inspect your browser's user-agent string.",keywords:"user agent browser device platform navigator inspect",popular:false},
  {id:"browser-support",name:"Browser capability checker",category:"Developer",emoji:"🧪",desc:"Check common browser APIs available on this device.",keywords:"browser support feature detection web api canvas storage crypto",popular:false},
  {id:"mime-lookup",name:"MIME type lookup",category:"Files",emoji:"📄",desc:"Find a common MIME type from a file extension.",keywords:"mime content type file extension lookup",popular:false},
  {id:"file-size",name:"File size converter",category:"Files",emoji:"💽",desc:"Convert a file size between bytes and larger units.",keywords:"file size bytes kb mb gb convert",popular:false},
  {id:"file-hash",name:"File checksum generator",category:"Files",emoji:"🧿",desc:"Generate a SHA-256 checksum for a local file.",keywords:"file checksum hash sha256 verify integrity local",popular:false}
  ,{id:"scientific-calculator",name:"Scientific calculator",category:"Math",emoji:"🧪",desc:"Calculate trigonometry, powers, roots, logarithms, factorials and more.",keywords:"scientific calculator sin cos tan trig radians degrees pi e sqrt square power exponent logarithm ln log factorial advanced math",popular:true}
  ,{id:"svg-viewer",name:"SVG image viewer",category:"Image",emoji:"🖼️",desc:"Open, preview and inspect SVG image files or pasted SVG markup.",keywords:"svg viewer image vector preview open display xml graphic scalable",popular:true}
  ,{id:"html-viewer",name:"HTML code viewer",category:"Developer",emoji:"🌐",desc:"View HTML source with a sandboxed live preview.",keywords:"html viewer source code editor preview inspect website markup",popular:true}
  ,{id:"markdown-viewer",name:"Markdown viewer",category:"Developer",emoji:"Ⓜ️",desc:"Preview Markdown documents with headings, lists, links and code blocks.",keywords:"markdown md viewer preview render read document github readme",popular:true}
  ,{id:"json-tree-viewer",name:"JSON tree viewer",category:"Developer",emoji:"🌳",desc:"Explore JSON data as a collapsible tree and inspect its structure.",keywords:"json tree viewer explorer inspect nested object array structure",popular:false}
  ,{id:"text-inspector",name:"Text inspector",category:"Text",emoji:"🔍",desc:"Inspect characters, lines, whitespace and Unicode details in text.",keywords:"text inspector analyze characters spaces unicode line endings diagnostics",popular:false}
  ,{id:"code-studio",name:"Code editor & viewer",category:"Developer",emoji:"⌘",desc:"Edit and inspect 26 programming, configuration and markup languages locally with syntax colouring and safe previews.",keywords:"code editor viewer source editor syntax highlight programming languages python java javascript typescript c cpp c sharp go rust php ruby swift kotlin dart sql html css json xml yaml markdown bash powershell lua r local",popular:true}
  ,{id:"json-formatter",name:"JSON formatter & validator",category:"Developer",emoji:"{ }",desc:"Validate, format, minify and inspect JSON locally.",keywords:"json formatter beautifier pretty print minify validate syntax developer",popular:true}
  ,{id:"text-diff",name:"Text difference checker",category:"Text",emoji:"⇄",desc:"Compare two text versions and identify added, removed and changed lines.",keywords:"diff compare text changes difference versions lines compare files",popular:false}
  ,{id:"base64-tool",name:"Base64 encoder & decoder",category:"Developer",emoji:"64",desc:"Encode or decode UTF-8 text as Base64 without uploading it.",keywords:"base64 encode decode text utf8 developer converter",popular:false}
  ,{id:"temperature",name:"Temperature converter",category:"General",emoji:"🌡️",desc:"Convert Celsius, Fahrenheit and Kelvin values.",keywords:"temperature converter celsius fahrenheit kelvin heat cold",popular:false}
  ,{id:"length-converter",name:"Length converter",category:"General",emoji:"📏",desc:"Convert metric and imperial length units.",keywords:"length distance metres kilometers inches feet yards miles convert",popular:false}
  ,{id:"pressure-converter",name:"Pressure converter",category:"General",emoji:"🧭",desc:"Convert pascals, kilopascals, bar, psi and atmospheres.",keywords:"pressure pascal kpa bar psi atm conversion",popular:false}
  ,{id:"percentage-change",name:"Percentage change calculator",category:"Math",emoji:"📊",desc:"Calculate the absolute and percentage change between two values.",keywords:"percentage change increase decrease percent difference old new",popular:false}
  ,{id:"color-converter",name:"HEX RGB HSL colour converter",category:"Developer",emoji:"🎨",desc:"Convert HEX colour values into RGB, RGBA and HSL formats.",keywords:"hex rgb hsl color colour converter css",popular:false}
  ,{id:"color-mixer",name:"Colour mixer",category:"Developer",emoji:"🖌️",desc:"Blend two HEX colours and calculate the resulting colour.",keywords:"color colour mixer blend mix combine hex rgb",popular:false}
  ,{id:"css-specificity",name:"CSS specificity checker",category:"Developer",emoji:"#️⃣",desc:"Estimate selector specificity and show its tuple order.",keywords:"css selector specificity id class element pseudo class weight",popular:false}
  ,{id:"http-status",name:"HTTP status code reference",category:"Developer",emoji:"🌐",desc:"Look up common HTTP response status codes and meanings.",keywords:"http status code 200 301 400 401 403 404 500 api response",popular:false}
  ,{id:"spreadsheet-maker",name:"Spreadsheet maker",category:"Productivity",emoji:"▦",desc:"Create editable spreadsheets with formulas, rows, columns and CSV import/export.",keywords:"spreadsheet maker spreadsheet editor excel sheets workbook table cells formula sum average csv import export rows columns",popular:true}
];
