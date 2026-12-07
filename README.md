# Open Image Edit Studio

🔗 **Live demo:** https://bibek-cse.github.io/image-edit-studio/

A free web app for image + text → image editing with open-weight models. Upload an image, write a prompt, pick one or more models, and download the results.

## ✎ Image Editing (home page)

Use the **Image Editing | AI Generation** switch at the top of either page to move between the manual editor and the AI (prompt-based) page.

🔗 https://bibek-cse.github.io/image-edit-studio/ (opens first)  ·  AI Generation: https://bibek-cse.github.io/image-edit-studio/ai.html

The **Image Editing** page is a manual editor that runs entirely in the browser, with no AI and no uploads. Click to upload one or more images and the editor opens.

1. **Adjust**: brightness, contrast, saturation, gamma, warmth, sharpen, blur, edge-preserving smoothness, beauty (skin smoothing), noise, JPEG quality and re-compression. Apply to the whole image or to a selection only.
2. **Crop & replace**: select any region (drag, or type X/Y/W/H, which stays the same across images). Erase it by filling from its surroundings, import another image into it (e.g. a new signature: *Remove white background* + *Multiply*), **draw a new signature by hand** (tap inside the selected box to open a drawing pad; mouse, finger or stylus, pick an ink colour, and the old signature is erased automatically), copy a region as a movable layer, crop, or save the region. Every edit is also drawn into a **ground-truth manipulation mask**.
3. **Capture** (unconstrained acquisition): Digital original, Mobile capture, Print and scan, Screenshot, Screen recapture (moiré), Perspective variation (yaw/pitch/roll), Light and glare, Partial occlusion, JPEG compression, Motion blur, Low resolution. Conditions combine, every value can be fine-tuned, and 🎲 *Randomise* draws seeded values inside each condition's range.
4. **Save**: JPG/JPEG, PNG, PDF or WebP, with a size limit (under 5 MB, 1 MB, 200 KB … or custom). Quality is lowered first, then resolution. Optionally save the warped mask and a JSON of every setting. **Replace the original image** overwrites the file you opened (same name and format) in Chrome/Edge when it was opened with the upload box, by drag-and-drop or with *Open with* from the installed app; otherwise a Save dialog (or a same-name download) is used. **Batch** exports the whole queue (N random variants per image) as a ZIP with `masks/` and `manifest.json`.

## 📲 Install it as an app (desktop, tablet, phone)

Install the site once, and downloaded images open straight into **Image Editing**.

| Device | Install | Open an image in it |
|---|---|---|
| **Windows / macOS / Linux / ChromeOS** (Chrome or Edge) | Click **⤓ Install app** at the top of the page (or the install icon in the address bar) | Right-click any image → **Open with → Image Editing**. To make it the default: *Open with → Choose another app → Image Editing → Always*. Double-clicking also works once it's the default |
| **Android tablet / phone** (Chrome) | **⤓ Install app**, or menu ⋮ → *Install app* | In Gallery, Files or Downloads: **Share → Image Editing** |
| **iPad / iPhone** (Safari) | Share → **Add to Home Screen** | Open the app, tap the upload box, and pick from Photos or Files. iOS doesn't let web apps appear in "Open with" |

Everything still runs on your device: opened and shared images are never uploaded. Once installed, the editor also works offline.

## Models

| Model | License |
|---|---|
| Qwen-Image-Edit | Apache-2.0 |
| FLUX.1 Kontext [dev] | Non-commercial |
| FireRed-Image-Edit | Apache-2.0 |
| SDXL (CosXL Edit) | Non-commercial |

## How it works

The page runs entirely in your browser and calls free public Hugging Face Spaces for each model. There is no backend and no server cost.

## GPU quota

The Spaces run on free Hugging Face ZeroGPU, which has a small daily limit. Click **Sign in with Hugging Face** on the page so your generations use your own account's quota.

Out of quota? Click **Open in Colab** to run SDXL editing on your own free Colab GPU.

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/bibek-cse/image-edit-studio/blob/main/colab/sdxl_edit.ipynb)

## Enable "Sign in with Hugging Face" (one-time)

1. Go to <https://huggingface.co/settings/connected-applications> and create a new OAuth app.
2. Homepage URL: `https://bibek-cse.github.io/image-edit-studio/` · Redirect URL: `https://bibek-cse.github.io/image-edit-studio/ai.html`
3. Scopes: `openid`, `profile`, `read-repos`, `inference-api`
4. Copy the **Client ID** into `hfOAuthClientId` in `config.js` and push. The Client ID is public, so it's safe to commit. Never commit the client secret or any token.

## Files

```
index.html             Image Editing page (manual editor, home page)
common.js              shared helpers: theme, storage, install button, service worker
sw.js                  service worker: offline cache, receives shared images
manifest.webmanifest   app manifest: install, "Open with" for images, share target
icons/                 app icons
ai.html                AI Generation page (prompt-based models)
studio.html            redirect to index.html (old link)
studio.js              Image Editing: adjustments, region replace, capture simulation, export
studio.css             Image Editing styling
style.css              styling
app.js                 UI, sign-in, Hugging Face calls
engine.js              maps inputs to each Space's API
models.js              list of models and their Spaces
config.js              sign-in Client ID and Colab notebook path
colab/sdxl_edit.ipynb  SDXL editing notebook for Colab
```

## Note

Each model keeps its own license. FLUX.1 Kontext [dev] and SDXL (CosXL Edit) are for non-commercial / research use only.
