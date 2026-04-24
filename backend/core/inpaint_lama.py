import cv2
import numpy as np
import onnxruntime as ort
import os

class LaMaEngine:
    def __init__(self, model_path: str):
        if not os.path.exists(model_path):
            raise FileNotFoundError(f"LaMa ONNX model not found at {model_path}.")
        
        # Using DirectML for native Windows GPU acceleration
        providers = ['DmlExecutionProvider', 'CPUExecutionProvider']
        
        print("Loading LaMa into VRAM. This might take a few seconds...")
        self.session = ort.InferenceSession(model_path, providers=providers)
        
        self.input_img_name = self.session.get_inputs()[0].name
        self.input_mask_name = self.session.get_inputs()[1].name
        print("LaMa Engine Ready.")

    def heal(self, image: np.ndarray, mask: np.ndarray) -> np.ndarray:
        """
        Heals blemishes using the LaMa AI.
        Forces a strict 512x512 window around the mask to satisfy the ONNX model's fixed dimensions.
        """
        # 1. Find the bounding box of the user's brush stroke
        y_indices, x_indices = np.where(mask > 0)
        if len(y_indices) == 0:
            return image  
        
        y_min, y_max = np.min(y_indices), np.max(y_indices)
        x_min, x_max = np.min(x_indices), np.max(x_indices)

        # 2. Find the exact center of the blemish
        cy = (y_min + y_max) // 2
        cx = (x_min + x_max) // 2

        img_h, img_w = image.shape[:2]
        
        # 3. Define a 512x512 window around the center (256 pixels in each direction)
        # We clamp the window to the actual image boundaries
        top = max(0, cy - 256)
        bottom = min(img_h, cy + 256)
        left = max(0, cx - 256)
        right = min(img_w, cx + 256)

        # Extract the valid crop
        crop_img = image[top:bottom, left:right]
        crop_mask = mask[top:bottom, left:right]

        # 4. Calculate how much padding is needed to reach EXACTLY 512x512
        # (This triggers if the blemish is near the edge of the image)
        pad_top = max(0, 256 - cy)
        pad_bottom = max(0, (cy + 256) - img_h)
        pad_left = max(0, 256 - cx)
        pad_right = max(0, (cx + 256) - img_w)

        # Apply the padding
        # BORDER_REFLECT creates seamless "fake" skin at the edges so the AI doesn't hallucinate
        padded_img = cv2.copyMakeBorder(crop_img, pad_top, pad_bottom, pad_left, pad_right, cv2.BORDER_REFLECT)
        padded_mask = cv2.copyMakeBorder(crop_mask, pad_top, pad_bottom, pad_left, pad_right, cv2.BORDER_CONSTANT, value=0)

        # Ensure the mask is exactly 0 or 255
        padded_mask = (padded_mask > 0).astype(np.uint8) * 255

        # 5. Prepare Tensors for ONNX (Strictly 1x3x512x512)
        tensor_img = cv2.cvtColor(padded_img, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        tensor_img = np.transpose(tensor_img, (2, 0, 1))
        tensor_img = np.expand_dims(tensor_img, axis=0)

        tensor_mask = (padded_mask > 0).astype(np.float32)
        tensor_mask = np.expand_dims(tensor_mask, axis=0)
        tensor_mask = np.expand_dims(tensor_mask, axis=0)

        # 6. Run GPU Inference
        inputs = {
            self.input_img_name: tensor_img,
            self.input_mask_name: tensor_mask
        }
        output = self.session.run(None, inputs)[0]

        # 7. Post-Process Tensor back to BGR Image
        out_patch = output[0]  # Shape (3, 512, 512)
        out_patch = np.transpose(out_patch, (1, 2, 0)) # Shape (512, 512, 3)
        out_patch = (out_patch * 255.0).clip(0, 255).astype(np.uint8)
        out_patch = cv2.cvtColor(out_patch, cv2.COLOR_RGB2BGR)

        # 8. Strip away the padding to get our valid original area back
        valid_h = 512 - pad_bottom
        valid_w = 512 - pad_right
        valid_out_patch = out_patch[pad_top:valid_h, pad_left:valid_w]

        # 9. Seamlessly Blend Paste back into the original image
        # We feather the mask so the patched square doesn't have hard visible edges
        feathered_mask = cv2.GaussianBlur((crop_mask > 0).astype(np.float32), (5, 5), 0)
        feathered_mask = np.expand_dims(feathered_mask, axis=-1)

        original_crop = image[top:bottom, left:right].astype(np.float32)
        blended_crop = (valid_out_patch.astype(np.float32) * feathered_mask) + (original_crop * (1 - feathered_mask))
        
        result_image = image.copy()
        result_image[top:bottom, left:right] = blended_crop.astype(np.uint8)

        return result_image