const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const rateLimit = require("express-rate-limit");
const { randomUUID } = require("crypto");

const app = express();
const isProd = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 5000;

const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "todos.json");
const CLIENT_BUILD = path.join(__dirname, "..", "client", "build");

// CRA and reverse proxies send X-Forwarded-For; express-rate-limit expects trust proxy when that header exists
app.set("trust proxy", 1);

app.use(
    helmet({
        contentSecurityPolicy: false,
    })
);
app.use(compression());
app.use(express.json({ limit: "32kb" }));

const corsOrigin = process.env.CORS_ORIGIN;
app.use(
    cors({
        origin: corsOrigin ? corsOrigin.split(",").map((s) => s.trim()) : true,
    })
);

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: isProd ? 500 : 2000,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.method === "OPTIONS",
});

function loadTodos() {
    try {
        if (!fs.existsSync(DATA_FILE)) return [];
        const raw = fs.readFileSync(DATA_FILE, "utf8");
        const data = JSON.parse(raw);
        if (!Array.isArray(data)) return [];
        return data
            .filter((t) => t && typeof t.text === "string")
            .map((t) => ({
                id: typeof t.id === "string" ? t.id : String(t.id),
                text: t.text.slice(0, 5000),
            }));
    } catch (err) {
        console.error("Failed to load todos:", err.message);
        return [];
    }
}

function saveTodos(todos) {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        fs.writeFileSync(DATA_FILE, JSON.stringify(todos), "utf8");
    } catch (err) {
        console.error("Failed to save todos:", err.message);
    }
}

let todos = loadTodos();

function handleGetTodos(req, res) {
    res.json(todos);
}

function handlePostTodo(req, res) {
    const raw = req.body?.text;
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!text) {
        return res.status(400).json({ error: "text is required" });
    }
    if (text.length > 2000) {
        return res.status(400).json({ error: "text exceeds maximum length" });
    }
    const todo = { id: randomUUID(), text };
    todos.push(todo);
    saveTodos(todos);
    res.status(201).json(todo);
}

function handleDeleteTodo(req, res) {
    const { id } = req.params;
    if (!id || typeof id !== "string") {
        return res.status(400).json({ error: "invalid id" });
    }
    const before = todos.length;
    todos = todos.filter((t) => t.id !== id);
    if (todos.length === before) {
        return res.status(404).json({ error: "not found" });
    }
    saveTodos(todos);
    res.json({ success: true });
}

const api = express.Router();
api.use(apiLimiter);

api.get("/health", (req, res) => {
    res.json({ ok: true, uptime: process.uptime() });
});

api.get("/todos", handleGetTodos);
api.post("/todos", handlePostTodo);
api.delete("/todos/:id", handleDeleteTodo);

api.use((req, res) => {
    res.status(404).json({ error: "Not found" });
});

app.use("/api", api);

// Same handlers at /todos for older clients or REACT_APP_API_URL=http://localhost:5000 (no /api prefix)
app.get("/todos", apiLimiter, handleGetTodos);
app.post("/todos", apiLimiter, handlePostTodo);
app.delete("/todos/:id", apiLimiter, handleDeleteTodo);

if (isProd) {
    const indexHtml = path.join(CLIENT_BUILD, "index.html");
    if (fs.existsSync(indexHtml)) {
        app.use(
            express.static(CLIENT_BUILD, {
                maxAge: "1h",
                index: false,
                setHeaders(res, filePath) {
                    if (filePath.endsWith(".html")) {
                        res.setHeader("Cache-Control", "no-cache");
                    }
                },
            })
        );
        app.use((req, res, next) => {
            if (req.method !== "GET" && req.method !== "HEAD") {
                return next();
            }
            if (req.path.startsWith("/api")) {
                return next();
            }
            res.sendFile(indexHtml, (err) => (err ? next(err) : undefined));
        });
    } else {
        console.warn(
            `Production mode: client build not found at ${CLIENT_BUILD}. Run "npm run build" from the repo root.`
        );
    }
}

app.use((req, res) => {
    res.status(404).json({ error: "Not found" });
});

app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({
        error: isProd ? "Internal server error" : err.message || String(err),
    });
});

const server = app.listen(PORT, () => {
    console.log(
        `Server (${isProd ? "production" : "development"}) on http://localhost:${PORT}`
    );
});

server.on("error", (err) => {
    if (err.code === "EADDRINUSE") {
        console.error(
            `\nPort ${PORT} is already in use. Stop the other process or set PORT to a free port.\n`
        );
        process.exit(1);
    }
    throw err;
});

function shutdown(signal) {
    console.log(`\n${signal} received, closing…`);
    saveTodos(todos);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
}

["SIGINT", "SIGTERM"].forEach((sig) => {
    process.on(sig, () => shutdown(sig));
});
