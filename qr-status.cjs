// Replace the existing GET /api/status/:code block in server.js with:
// app.get("/api/status/:code", require("./qr-status.cjs")(supabase));
module.exports = function makeStatusHandler(supabase, now = Date.now) {
    return async function qrStatus(req, res) {
        res.set("Cache-Control", "no-store");
        const reply = (http, status, error) => res.status(http).json({
            matched: status === "Paid",
            name: null,
            status,
            ...(error ? { error } : {})
        });

        const code = req.params.code;
        if (typeof code !== "string" || !code.trim()) {
            return reply(400, null, "Invalid QR code");
        }

        try {
            const { data, error } = await supabase.from("QRCode")
                .select("status,expiredAt")
                .eq("qrString", code)
                .maybeSingle();

            if (error) throw error;
            if (!data) return reply(404, null, "QR code not found");
            if (data.status === "Paid" || data.status === "Expired") {
                return reply(200, data.status);
            }
            const expiry = Date.parse(data.expiredAt);
            if (data.status !== "Pending" || !Number.isFinite(expiry)) {
                return reply(500, null, "Invalid QR record");
            }
            return reply(200, expiry <= now() ? "Expired" : "Pending");
        } catch (err) {
            console.error("QR status lookup failed", err?.code ?? "unknown");
            return reply(503, null, "Payment status unavailable");
        }
    };
};
