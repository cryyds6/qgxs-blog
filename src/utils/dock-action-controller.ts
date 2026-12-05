export type DockActionKey =
	| "toggle-music-drawer"
	| "toggle-toc-drawer"
	| "toggle-announcement-drawer"
	| "toggle-tags-drawer"
	| "toggle-spine";

export type DockActionController = {
	run: (action: DockActionKey) => void;
};

type DockActionWindow = Window & {
	__fireflyDockActionController?: DockActionController;
	__fireflyDockActionPending?: DockActionKey[];
};

function getWindow(): DockActionWindow | null {
	if (typeof window === "undefined") return null;
	return window as DockActionWindow;
}

export function requestDockAction(action: DockActionKey): void {
	const targetWindow = getWindow();
	if (!targetWindow) return;

	const controller = targetWindow.__fireflyDockActionController;
	if (controller) {
		controller.run(action);
		return;
	}

	targetWindow.__fireflyDockActionPending =
		targetWindow.__fireflyDockActionPending || [];
	targetWindow.__fireflyDockActionPending.push(action);
}

export function bindDockActionController(
	controller: DockActionController,
): () => void {
	const targetWindow = getWindow();
	if (!targetWindow) return () => {};

	targetWindow.__fireflyDockActionController = controller;

	const pending = targetWindow.__fireflyDockActionPending;
	if (pending && pending.length > 0) {
		targetWindow.__fireflyDockActionPending = [];
		queueMicrotask(() => {
			if (targetWindow.__fireflyDockActionController === controller) {
				pending.forEach((action) => {
					controller.run(action);
				});
			}
		});
	}

	return () => {
		if (targetWindow.__fireflyDockActionController === controller) {
			delete targetWindow.__fireflyDockActionController;
		}
	};
}
