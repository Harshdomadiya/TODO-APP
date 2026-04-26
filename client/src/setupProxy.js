const { createProxyMiddleware } = require("http-proxy-middleware");

/**
 * Proxies /api/* to the Express app. More reliable than package.json "proxy"
 * when the dev server would otherwise return index.html for API paths.
 */
module.exports = function setupProxy(devServerApp) {
    const target =
        process.env.REACT_APP_DEV_API_PROXY || "http://127.0.0.1:5000";

    devServerApp.use(
        "/api",
        createProxyMiddleware({
            target,
            changeOrigin: true,
            secure: false,
        })
    );
};
