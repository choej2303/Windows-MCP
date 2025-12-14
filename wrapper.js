const { spawn } = require("child_process");
const path = require("path");

// Configuration
const PYTHON_PATH = path.join(__dirname, ".venv", "Scripts", "python.exe");
const SCRIPT_MODULE = "windows_mcp";

console.error(`[Wrapper] Starting Windows-MCP via Node.js wrapper`);
console.error(`[Wrapper] Python Path: ${PYTHON_PATH}`);

// Spawn the Python process
// We use -u for unbuffered output, though we handle buffering manually too
const pythonProcess = spawn(PYTHON_PATH, ["-m", SCRIPT_MODULE], {
  cwd: __dirname,
  stdio: ["pipe", "pipe", "pipe"], // We pipe stdio to filter it
  env: {
    ...process.env,
    PYTHONUNBUFFERED: "1", // Ensure Python doesn't buffer stdout
    PYTHONUTF8: "1", // Ensure UTF-8 encoding
    PYTHONPATH: path.join(__dirname, "src"), // Add src to path so windows_mcp module is found
  },
});

// Buffer to handle split chunks
let buffer = "";

// Handle stdout: Filter non-JSON lines
pythonProcess.stdout.on("data", (data) => {
  buffer += data.toString("utf8");

  let newlineIdx;
  while ((newlineIdx = buffer.indexOf("\n")) !== -1) {
    // Extract line
    let line = buffer.substring(0, newlineIdx).trim();
    // Move buffer forward
    buffer = buffer.substring(newlineIdx + 1);

    if (!line) continue;

    try {
      // Validate JSON by parsing.
      // This is the core filtering: if it's not JSON, it throws and goes to catch.
      JSON.parse(line);

      // If valid, pass to stdout with a clean newline
      process.stdout.write(line + "\n");
    } catch (e) {
      // If not JSON, it is likely a log message or noise.
      // Redirect to stderr so the client doesn't crash.
      console.error(`[Wrapper-Filtered] ${line}`);
    }
  }
});

// Handle stderr: Pass through directly
pythonProcess.stderr.on("data", (data) => {
  process.stderr.write(data);
});

pythonProcess.on("error", (err) => {
  console.error(`[Wrapper] Failed to spawn process: ${err.message}`);
  process.exit(1);
});

pythonProcess.on("close", (code) => {
  console.error(`[Wrapper] Python process exited with code ${code}`);
  process.exit(code || 0);
});

// Forward stdin to python process
process.stdin.pipe(pythonProcess.stdin);

// Handle signals to clean up child process
const cleanup = () => {
  if (pythonProcess) pythonProcess.kill();
};

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
process.on("exit", cleanup);
