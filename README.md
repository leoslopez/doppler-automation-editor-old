# `Doppler Automation Editor` — MFE build

## Dynamic content delay tests

Run `npm run test:dynamic-content` to verify sending delay options, HTTP payloads,
model reloads, translations, and undo/redo for dynamic content automations.
The suite uses AngularJS, Angular Translate, and the existing editor models and
services with mocked HTTP responses; it does not require a running Doppler backend.

## CDN cleanup during deployment

The Jenkins publishing pipeline runs a CDN cleanup after uploading mutable packages such as `main`,
`INT`, and pull request builds. If the pipeline needs to run faster or the cleanup has to be skipped
temporarily, pass `--skip-clean` to `build-n-publish.sh`.

Example:

```sh
sh build-n-publish.sh \
    --package=${PKG_NAME} \
    --commit=${GIT_COMMIT} \
    --name=main \
    --skip-clean
```
