import cv2
import numpy as np

class CVEngine:
    def __init__(self):
        # We can store config here if needed later (e.g., dynamic radius based on image size)
        pass

    def heal(self, image: np.ndarray, mask: np.ndarray, dilation_iters: int = 2) -> np.ndarray:
        """
        Heals small spots using CPU-based Telea Inpainting.
        :param image: BGR numpy array of the original image
        :param mask: Grayscale numpy array (255 for pixels to remove, 0 for background)
        :param dilation_iters: How much to expand the mask to grab healthy skin.
        """
        # 1. Dilate (Feather) the mask slightly to grab healthy surrounding skin
        # A 3x3 kernel is standard for precision spot healing
        kernel = np.ones((3, 3), np.uint8)
        dilated_mask = cv2.dilate(mask, kernel, iterations=dilation_iters)
        
        # 2. Apply Telea Inpainting
        # inpaintRadius=3 is the distance it looks around the mask for healthy pixels
        healed_image = cv2.inpaint(image, dilated_mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)
        
        return healed_image