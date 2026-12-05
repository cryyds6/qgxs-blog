export type NavDrawerController = {
	toggle: () => void;
	isOpen: () => boolean;
};

type NavDrawerWindow = Window & {
	__fireflyNavDrawerController?: NavDrawerController;
	__fireflyNavDrawerPendingToggle?: boolean;
};

export const NAV_DRAWER_STATE_EVENT = "firefly:nav-drawer-state";

function getWindow(): NavDrawerWindow | null {
	if (typeof window === "undefined") return null;
	return window as NavDrawerWindow;
}

export function requestNavDrawerToggle(): void {
	const targetWindow = getWindow();
	if (!targetWindow) return;

	const controller = targetWindow.__fireflyNavDrawerController;
	if (controller) {
		controller.toggle();
		return;
	}

	targetWindow.__fireflyNavDrawerPendingToggle = true;
}

export function bindNavDrawerController(
	controller: NavDrawerController,
): () => void {
	const targetWindow = getWindow();
	if (!targetWindow) return () => {};

	targetWindow.__fireflyNavDrawerController = controller;

	if (targetWindow.__fireflyNavDrawerPendingToggle) {
		targetWindow.__fireflyNavDrawerPendingToggle = false;
		queueMicrotask(() => {
			if (targetWindow.__fireflyNavDrawerController === controller) {
				controller.toggle();
			}
		});
	}

	return () => {
		if (targetWindow.__fireflyNavDrawerController === controller) {
			delete targetWindow.__fireflyNavDrawerController;
		}
	};
}

export function dispatchNavDrawerState(open: boolean): void {
	if (typeof window === "undefined") return;
	window.dispatchEvent(
		new CustomEvent(NAV_DRAWER_STATE_EVENT, { detail: { open } }),
	);
}
