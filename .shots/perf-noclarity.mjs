import { chromium } from "playwright";

const BASE = "http://localhost:4322";

async function one(browser, url, mobile) {
	const page = await browser.newPage({
		viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
		deviceScaleFactor: mobile ? 3 : 1,
		isMobile: mobile,
		hasTouch: mobile,
	});
	if (mobile) {
		const cdp = await page.context().newCDPSession(page);
		await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	}
	await page.goto(`${BASE}${url}`, { waitUntil: "load" });
	await page.waitForTimeout(3000);
	await page.evaluate(() => {
		window.__f = [];
		window.__lt = [];
		new PerformanceObserver((l) =>
			l.getEntries().forEach((e) => window.__lt.push(Math.round(e.duration))),
		).observe({ entryTypes: ["longtask"] });
		let last = performance.now();
		const tick = (t) => {
			window.__f.push(Math.round(t - last));
			last = t;
			if (window.__s) requestAnimationFrame(tick);
		};
		window.__s = true;
		requestAnimationFrame(tick);
	});
	for (let i = 0; i < 26; i++) {
		await page.evaluate((dy) => window.scrollBy(0, dy), 900);
		await page.waitForTimeout(110);
	}
	const r = await page.evaluate(() => {
		window.__s = false;
		const raw = window.__f.slice(2);
		const f = [...raw].sort((a, b) => a - b);
		return {
			worst: f[f.length - 1] || 0,
			janky: raw.filter((x) => x > 50).length,
			ltTotal: window.__lt.reduce((a, b) => a + b, 0),
		};
	});
	await page.close();
	return r;
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
for (const [url, mobile, label] of [
	["/", true, "移动 首页"],
	["/posts/pages-cms/", true, "移动 文章"],
	["/list/", true, "移动 列表"],
	["/posts/pages-cms/", false, "桌面 文章"],
]) {
	const runs = [];
	for (let i = 0; i < 3; i++) runs.push(await one(browser, url, mobile));
	const worst = runs.map((r) => r.worst).sort((a, b) => a - b);
	console.log(
		`${label.padEnd(8)} 最差帧三轮=${worst.join(", ")}ms（中位 ${worst[1]}） 掉帧=${runs.map((r) => r.janky).join("/")} longtask合计=${runs.map((r) => r.ltTotal).join("/")}ms`,
	);
}
await browser.close();
