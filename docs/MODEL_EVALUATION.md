# Vision model evaluation

Open Model Lab in the engineering area or the evaluation panel in Weed Vision. Select image classification or object detection, enter a Hugging Face model ID and a limited-scope token, and select images you have permission to share. The browser sends images and the token to Hugging Face for hosted inference. The app does not save them. Provider availability, access permissions and usage charges depend on the selected model and account.

The lab accepts up to 10 JPEG, PNG or WebP images, with a 10 MB per-image and 20 MB total limit. For classification, enter the known label for each image. Accuracy compares the highest-scoring prediction with the normalized label. For detection, enter a JSON array of ground-truth boxes per image:

```json
[{"label":"weed","xmin":0.1,"ymin":0.2,"xmax":0.5,"ymax":0.7}]
```

Coordinates are normalized to the image dimensions, with the origin at the top left. Use `[]` for an image with no target objects. Leave the field blank to exclude an image from detection scoring. Detection matches same-label boxes once each in descending confidence order at IoU 0.5. Precision, recall and F1 use up to 20 returned predictions per image. Undefined rates appear as n/a. These are sample metrics, not mAP or a field-performance guarantee.

Pin completed runs to compare models on the same selected images and annotations. Download the report or comparison as JSON. Reports omit tokens and image bytes, but contain labels, filenames and annotations that may be sensitive. Latency includes network time. Hub metadata is checked before and after inference when available, but the hosted revision is not pinned. A matching observed revision does not prove which revision served the request.

Run `npm run test:model-evaluation-browser` with Chromium installed for a simulated-provider browser test and `npm test` for scoring tests. Before release, verify the intended provider, model license, token permissions and live inference using an authorized test account. For reliable agricultural evaluation, use a representative held-out dataset and inspect failure cases under varied lighting, terrain and growth stages.

Training and fine-tuning must run on Kaggle or Google Colab under the project instructions. This workflow performs inference only.

## Robot Studio observation replay

After a completed object-detection evaluation with labeled data, select a tested image and enter the exact target label used by the model. Open the replay in Robot Studio to evaluate the active design's logic against the highest-scoring matching bounding box. The horizontal offset is derived from the box center in image coordinates. The graph's configured confidence threshold still applies. An absent or invalid matching box produces no detection.

This is a single recorded observation, with neutral example values for other sensors. It does not run the model continuously, change a design, grant rewards, or connect to hardware. The tab's session storage contains the derived observation and model metadata only, without image bytes or tokens. Clear the replay in Studio when finished. The hosted model revision remains unpinned.

## Camera inference in Robot Studio

1. Complete a labeled object-detection evaluation in Model Lab.
2. Choose a tested image with a matching target label and select **Use tested model in Studio**.
3. In Robot Studio, review the model and sample score. Optionally attach the configuration to the active design on this device.
4. Enter a limited-scope Hugging Face token, choose a frame limit, read the upload and cost notice, and explicitly consent.
5. Start the camera session and grant browser camera permission. Stop at any time.

The bench sends at most 12 JPEG frames per session, at least 10 seconds apart after each response. It evaluates the active design's logic using the latest matching detection, confidence and horizontal offset. Other sensor values are neutral examples. Changing designs stops the session. The camera stops on completion, cancellation or leaving Studio. An already-sent request may still finish.

The token and frames are not saved by the app. The provider receives the frames and token for inference and may charge for requests. An optional device attachment stores only the model configuration and sample metrics, keyed by design ID. It does not travel with cloud designs or design exports. Remove the attachment in the bench. The tab selection is stored in session storage.

The Hub revision is checked when available, but hosted inference is not revision-pinned. Sample F1 is descriptive and does not establish field accuracy. The bench does not control physical hardware, run in verified missions, or award career credit. A calibrated field sensor pipeline, model license review and live provider testing remain necessary for deployment.

The model evaluation browser test uses a simulated camera and provider. It covers selection, inference, graph preview and device attachment. It does not verify a real camera or live provider account.
