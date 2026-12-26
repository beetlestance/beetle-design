const loadDesignScreen = () => import('../features/design/DesignScreen.js');
const loadReview = () => import('../features/review/Review.js');
export { loadDesignScreen, loadReview };

/** Warm the destination chunk on intent. A failed preload can be retried by the route. */
export function preloadWorkbench(design: boolean) {
  void (design ? loadDesignScreen() : loadReview()).catch(() => undefined);
}
