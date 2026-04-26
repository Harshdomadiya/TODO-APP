import React, { useEffect, useState, useCallback, useRef } from "react";
import axios from "axios";
import "./App.css";

const API_BASE = (process.env.REACT_APP_API_URL || "/api").replace(/\/$/, "");
const MAX_LEN = 2000;

function formatApiError(err, fallback) {
  const data = err.response?.data;
  if (typeof data === "string" && data.includes("<!DOCTYPE")) {
    return (
      "The dev server returned the app shell instead of task data from the API. " +
      "From the project root run npm run dev (starts API on port 5000 and this app), " +
      'wait until you see "Server" and "localhost:5000" in the terminal, then refresh this tab.'
    );
  }
  if (data && typeof data === "object") {
    if (typeof data.error === "string") return data.error;
    if (typeof data.message === "string") return data.message;
  }
  if (!err.response) {
    return (
      "Could not reach the task server. From the project folder, run npm run dev " +
      "(that starts the API and this app together)."
    );
  }
  const status = err.response.status;
  if (status === 502 || status === 504) {
    return "The API is not running or is still starting. Try npm run dev from the project root.";
  }
  if (status === 429) {
    return "Too many requests. Wait a minute and try again.";
  }
  return err.message || fallback;
}

function App() {
  const [todos, setTodos] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const refresh = useCallback(() => {
    setError(null);
    return axios
      .get(`${API_BASE}/todos`)
      .then((res) => setTodos(res.data))
      .catch((e) => {
        setError(
          formatApiError(e, "We could not load your tasks. Check your connection and try again.")
        );
      });
  }, []);

  useEffect(() => {
    setLoading(true);
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const addTodo = async (e) => {
    e?.preventDefault?.();
    const text = input.trim();
    if (!text || loading) return;
    setError(null);
    try {
      const res = await axios.post(`${API_BASE}/todos`, { text });
      setTodos((prev) => [...prev, res.data]);
      setInput("");
      inputRef.current?.focus();
    } catch (err) {
      setError(formatApiError(err, "Could not add that task. Please try again."));
    }
  };

  const deleteTodo = async (id) => {
    setError(null);
    try {
      await axios.delete(`${API_BASE}/todos/${encodeURIComponent(id)}`);
      setTodos((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError(formatApiError(err, "Could not remove that task. Please try again."));
    }
  };

  const remaining = MAX_LEN - input.length;
  const showCounter = input.length > MAX_LEN * 0.75;

  return (
    <main className="app" aria-labelledby="page-title">
      <div className="app-card">
        <header className="app-header">
          <h1 id="page-title" className="title">
            Your tasks
          </h1>
          <p className="subtitle">
            Capture what you need to do. Press <kbd>Enter</kbd> to add quickly.
          </p>
        </header>

        {error && (
          <div className="error-banner" role="alert">
            <span className="error-text">{error}</span>
            <button
              type="button"
              className="btn-dismiss"
              onClick={() => setError(null)}
              aria-label="Dismiss error message"
            >
              Close
            </button>
          </div>
        )}

        <form className="composer" onSubmit={addTodo} aria-label="Add a new task">
          <label htmlFor="todo-input" className="label">
            What do you need to do?
          </label>
          <div className="input-row">
            <input
              ref={inputRef}
              id="todo-input"
              className="text-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Buy groceries, call dentist…"
              disabled={loading}
              maxLength={MAX_LEN}
              autoComplete="off"
              aria-describedby="todo-hint"
              aria-invalid={error ? "true" : undefined}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || !input.trim()}
            >
              Add task
            </button>
          </div>
          <p id="todo-hint" className="hint">
            {showCounter ? (
              <>
                <span className={remaining < 100 ? "hint-warn" : ""}>
                  {remaining} characters left
                </span>
                {" · "}
              </>
            ) : null}
            Tasks are saved automatically.
          </p>
        </form>

        <section
          className="list-section"
          aria-labelledby="list-heading"
          aria-busy={loading}
        >
          <div className="list-toolbar">
            <h2 id="list-heading" className="list-heading">
              {loading ? "Loading…" : `Open tasks (${todos.length})`}
            </h2>
            {!loading && todos.length > 0 && (
              <span className="list-meta" aria-live="polite">
                Tap Remove when you finish a task.
              </span>
            )}
          </div>

          {loading ? (
            <ul className="todo-list skeleton" aria-hidden="true">
              {[1, 2, 3].map((i) => (
                <li key={i} className="todo-item skeleton-row">
                  <span className="skeleton-line" />
                  <span className="skeleton-btn" />
                </li>
              ))}
            </ul>
          ) : todos.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true" />
              <p className="empty-title">Nothing here yet</p>
              <p className="empty-text">
                Add your first task using the field above. You can always come back
                to this list later.
              </p>
            </div>
          ) : (
            <ul className="todo-list">
              {todos.map((todo) => (
                <li key={todo.id} className="todo-item">
                  <span className="todo-text">{todo.text}</span>
                  <button
                    type="button"
                    className="btn btn-remove"
                    onClick={() => deleteTodo(todo.id)}
                    aria-label={`Remove task: ${todo.text}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

export default App;
