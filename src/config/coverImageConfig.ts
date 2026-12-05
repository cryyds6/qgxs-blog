import type { CoverImageConfig } from "../types/config";

/**
 * 文章封面图配置
 *
 * enableInPost - 是否在文章详情页显示封面图
 *
 * 随机封面图使用说明：
 * 1. 在文章的 Frontmatter 中添加 image: "api" 即可使用随机图功能
 * 2. 系统会依次尝试所有配置的 API，全部失败后使用备用图片
 *
 * // 文章 Frontmatter 示例：
 * ---
 * title: 文章标题
 * image: "api"
 * ---
 */
export const coverImageConfig: CoverImageConfig = {
	// 是否在文章详情页显示封面图
	enableInPost: true,

	randomCoverImage: {
		// 随机封面图功能开关
		enable: true,
		// 封面图API列表
		// 前 16 项是自托管图池（960x540 WebP，单张 20-70KB），按文章 seed 稳定轮换；
		// 外链随机图单张可达 1-2MB，仅作为图池全部失效时的兜底，放最后
		apis: [
			"/assets/covers/cover-01.webp",
			"/assets/covers/cover-02.webp",
			"/assets/covers/cover-03.webp",
			"/assets/covers/cover-04.webp",
			"/assets/covers/cover-05.webp",
			"/assets/covers/cover-06.webp",
			"/assets/covers/cover-07.webp",
			"/assets/covers/cover-08.webp",
			"/assets/covers/cover-09.webp",
			"/assets/covers/cover-10.webp",
			"/assets/covers/cover-11.webp",
			"/assets/covers/cover-12.webp",
			"/assets/covers/cover-13.webp",
			"/assets/covers/cover-14.webp",
			"/assets/covers/cover-15.webp",
			"/assets/covers/cover-16.webp",
			"https://t.alcy.cc/ycy",
			"https://uapis.cn/api/v1/random/image?category=acg&type=mb",
			"https://www.dmoe.cc/random.php",
		],
		// API失败时的回退图片路径（相对于src目录或以/开头的public目录路径）
		fallback: "assets/images/cover.avif",
		// 是否显示加载动画
		showLoading: true,
	},
};
