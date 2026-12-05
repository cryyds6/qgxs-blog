import { coverImageConfig } from "../config/coverImageConfig";
import { siteConfig } from "../config/siteConfig";
import type { ImageFormat } from "../types/config";

const { randomCoverImage } = coverImageConfig;

/**
 * 根据seed生成确定性hash值
 */
function getSeedHash(seed?: string): number {
	return seed
		? Math.abs(
				seed.split("").reduce((acc, char) => {
					return ((acc << 5) - acc + char.charCodeAt(0)) | 0;
				}, 0),
			)
		: 0;
}

/** 仅外链随机图需要 seed 参数；本地图池靠文件名轮换，加参数只会破坏缓存 */
function isRemoteApi(apiUrl: string): boolean {
	return /^(https?:)?\/\//i.test(apiUrl);
}

/**
 * 为API URL添加seed参数，确保每篇文章获取不同图片
 */
function appendSeedParam(apiUrl: string, hash: number): string {
	if (hash === 0 || !isRemoteApi(apiUrl)) return apiUrl;
	const separator = apiUrl.includes("?") ? "&" : "?";
	return `${apiUrl}${separator}v=${hash}`;
}

/**
 * 按 seed 排出候选顺序：本地图池从 hash 位置开始轮换，
 * 外链随机图只排在末尾兜底，避免稳定命中大图接口。
 */
function getOrderedCandidates(hash: number): string[] {
	const apis = randomCoverImage.apis ?? [];
	const local = apis.filter((api) => !isRemoteApi(api));
	const remote = apis.filter((api) => isRemoteApi(api));
	if (local.length === 0) {
		return remote.map((api) => appendSeedParam(api, hash));
	}
	const start = hash % local.length;
	const orderedLocal = local.map(
		(_, index) => local[(start + index) % local.length],
	);
	return [...orderedLocal, ...remote.map((api) => appendSeedParam(api, hash))];
}

/**
 * 处理文章封面图
 * 当image字段为"api"时，返回第一个API的URL（客户端会按顺序尝试所有API）
 * @param image - 文章frontmatter中的image字段值
 * @param seed - 用于生成唯一URL的种子（文章id或slug）
 */
export function processCoverImageSync(
	image: string | undefined,
	seed?: string,
): string {
	if (!image || image === "") {
		if (
			randomCoverImage.enable &&
			randomCoverImage.apis &&
			randomCoverImage.apis.length > 0
		) {
			return getOrderedCandidates(getSeedHash(seed))[0] ?? "";
		}
		return "";
	}

	if (image !== "api") {
		return image;
	}

	if (
		!randomCoverImage.enable ||
		!randomCoverImage.apis ||
		randomCoverImage.apis.length === 0
	) {
		return "";
	}

	// 首图按 seed 从图池轮换，失败时由客户端按顺序尝试后续候选
	return getOrderedCandidates(getSeedHash(seed))[0] ?? "";
}

/**
 * 获取所有随机封面图API URL列表（带seed参数）
 * 用于客户端按顺序尝试，第一个成功即使用，全部失败则使用兜底图片
 * @param image - 文章frontmatter中的image字段值
 * @param seed - 用于生成唯一URL的种子（文章id或slug）
 */
export function getApiUrlList(
	image: string | undefined,
	seed?: string,
): string[] {
	const useApi = !image || image === "" || image === "api";
	if (!useApi || !randomCoverImage.enable || !randomCoverImage.apis) {
		return [];
	}

	return getOrderedCandidates(getSeedHash(seed));
}

/**
 * 获取图片优化格式配置
 */
export function getImageFormats(): ImageFormat[] {
	const formatConfig = siteConfig.imageOptimization?.formats ?? "both";
	switch (formatConfig) {
		case "avif":
			return ["avif"];
		case "webp":
			return ["webp"];
		default:
			return ["avif", "webp"];
	}
}

/**
 * 获取图片优化质量配置
 */
export function getImageQuality(): number {
	return siteConfig.imageOptimization?.quality ?? 80;
}

/**
 * 获取图片回退格式
 */
export function getFallbackFormat(): "avif" | "webp" {
	const formatConfig = siteConfig.imageOptimization?.formats ?? "both";
	return formatConfig === "avif" ? "avif" : "webp";
}

/**
 * 检查是否需要为图片添加 referrerpolicy="no-referrer" 以解决防盗链 403 问题
 */
export function shouldAddNoReferrer(urlStr: string): boolean {
	if (!urlStr.startsWith("http")) return false;
	const domains = siteConfig.imageOptimization?.noReferrerDomains || [];
	if (domains.length === 0) return false;
	try {
		const hostname = new URL(urlStr).hostname;
		return domains.some((pattern) => {
			const regexPattern = pattern.replace(/\./g, "\\.").replace(/\*/g, ".*");
			return new RegExp(`^${regexPattern}$`).test(hostname);
		});
	} catch {
		return false;
	}
}
