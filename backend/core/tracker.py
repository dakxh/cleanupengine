import cv2
import numpy as np

class MaskTracker:
    def __init__(self):
        pass

    def track_mask(self, frame1: np.ndarray, frame2: np.ndarray, mask: np.ndarray) -> np.ndarray:
        """
        Tracks a mask from frame1 to frame2 using CSRT bounding box tracking.
        Returns the translated mask for frame2.
        """
        # 1. Find the bounding box of the mask
        y_indices, x_indices = np.where(mask > 0)
        if len(y_indices) == 0:
            return mask # Empty mask, return as is

        y_min, y_max = np.min(y_indices), np.max(y_indices)
        x_min, x_max = np.min(x_indices), np.max(x_indices)
        
        # Format for OpenCV tracker: (x, y, w, h)
        bbox = (int(x_min), int(y_min), int(x_max - x_min), int(y_max - y_min))

        # 2. Initialize CSRT Tracker on Frame 1
        # CSRT is highly accurate for small features (like blemishes)
        tracker = cv2.TrackerCSRT_create()
        tracker.init(frame1, bbox)

        # 3. Update Tracker on Frame 2
        success, new_bbox = tracker.update(frame2)

        if not success:
            # If tracking fails (e.g., face turned completely away), return original mask
            return mask

        # 4. Calculate Movement Delta (dx, dy)
        old_center_x = x_min + (bbox[2] / 2.0)
        old_center_y = y_min + (bbox[3] / 2.0)
        
        new_center_x = new_bbox[0] + (new_bbox[2] / 2.0)
        new_center_y = new_bbox[1] + (new_bbox[3] / 2.0)

        dx = new_center_x - old_center_x
        dy = new_center_y - old_center_y

        # 5. Translate the Mask Pixels
        # We use an Affine Transformation matrix to slide the mask by dx, dy
        rows, cols = mask.shape
        M = np.float32([[1, 0, dx], [0, 1, dy]])
        
        # cv2.warpAffine flawlessly shifts the mask and pads the edges with 0 (black/unmasked)
        translated_mask = cv2.warpAffine(mask, M, (cols, rows))

        return translated_mask