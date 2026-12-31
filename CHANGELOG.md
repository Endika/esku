# Changelog

## [1.19.11](https://github.com/Endika/esku/compare/v1.19.10...v1.19.11) (2026-12-31)


### Bug Fixes

* **deps:** bump ws in the browser harness to clear its advisories ([d455957](https://github.com/Endika/esku/commit/d455957beaa6a930885f217a89cfb6c742db44b6))

## [1.19.10](https://github.com/Endika/esku/compare/v1.19.9...v1.19.10) (2026-12-31)


### Bug Fixes

* **deps:** bump dev dependencies to clear security advisories ([7bf68a6](https://github.com/Endika/esku/commit/7bf68a6fb86269543d31c9093e76dd61c1d7ae40))

## [1.19.9](https://github.com/Endika/esku/compare/v1.19.8...v1.19.9) (2026-12-01)


### Bug Fixes

* **deps:** bump glob override to 14 and cross-spawn to 7.1 ([3442a71](https://github.com/Endika/esku/commit/3442a71edb679410f4eda0255d3079b27c8a6573))

## [1.19.8](https://github.com/Endika/esku/compare/v1.19.7...v1.19.8) (2026-11-23)


### Bug Fixes

* **pwa:** precache the app again so installed apps update ([4f8bc0e](https://github.com/Endika/esku/commit/4f8bc0e223f32c1576309afa299adbcdff6a45a8))

## [1.19.7](https://github.com/Endika/esku/compare/v1.19.6...v1.19.7) (2026-10-26)


### Bug Fixes

* **harness:** open the diagnostics panel through its details element ([48f4093](https://github.com/Endika/esku/commit/48f409357d96d8df2182691b588b322ec6f056d6))

## [1.19.6](https://github.com/Endika/esku/compare/v1.19.5...v1.19.6) (2026-10-26)


### Bug Fixes

* **deps:** patch zod, ip-address and serialize-javascript advisories ([8f4bd63](https://github.com/Endika/esku/commit/8f4bd6339892dfa84d846709285bdcb8a7b4e268))

## [1.19.5](https://github.com/Endika/esku/compare/v1.19.4...v1.19.5) (2026-10-02)


### Bug Fixes

* **deps:** bump ip-address in the browser harness past the NAT64 SSRF advisory ([9389640](https://github.com/Endika/esku/commit/9389640bcc53167e81d35814dcb7153c30a1a4d0))

## [1.19.4](https://github.com/Endika/esku/compare/v1.19.3...v1.19.4) (2026-09-28)


### Bug Fixes

* settle cancelled captures and report teach-panel failures ([6c21450](https://github.com/Endika/esku/commit/6c21450d0381463220ef5c1c47c12eb7bdd9b1fc))
* tell the user when clearing storage or reading its size fails ([3b70008](https://github.com/Endika/esku/commit/3b70008986f00014fa683d9ee81eda1cd82b9342))

## [1.19.3](https://github.com/Endika/esku/compare/v1.19.2...v1.19.3) (2026-09-28)


### Bug Fixes

* say the model is broken, not the connection, when a downloaded model file is damaged ([bd3306b](https://github.com/Endika/esku/commit/bd3306b73f88205e55f256e9994d5a0eef0164aa))
* say when reading a frame fails instead of stopping in silence, and keep trying ([f534788](https://github.com/Endika/esku/commit/f5347888bfbad2518a8bb2f9af5139a7fb5acb45))

## [1.19.2](https://github.com/Endika/esku/compare/v1.19.1...v1.19.2) (2026-09-28)


### Bug Fixes

* credit LSE-FS-UVigo in the app footnote ([0b36a1c](https://github.com/Endika/esku/commit/0b36a1c819813a67d5fd3d94ae164f7a9be4f076))

## [1.19.1](https://github.com/Endika/esku/compare/v1.19.0...v1.19.1) (2026-09-27)


### Bug Fixes

* say continuous signing gets about 4 in 10 signs right, as measured ([c624224](https://github.com/Endika/esku/commit/c6242243f9f2697d863a166d81da4a071a38206a))

## [1.19.0](https://github.com/Endika/esku/compare/v1.18.0...v1.19.0) (2026-09-27)


### Features

* add a Deletrear switch that reads fingerspelled letters ([294a800](https://github.com/Endika/esku/commit/294a8003aa6234b2edb7317e414a8d501cdcbf0a))


### Bug Fixes

* refuse damaged model files and say when face or body tracking did not load ([682a7b5](https://github.com/Endika/esku/commit/682a7b5235310f6b2d1ebc7d6429f55fb064fa63))

## [1.18.0](https://github.com/Endika/esku/compare/v1.17.0...v1.18.0) (2026-09-23)


### Features

* add a light/dark theme toggle beside the version ([f3afdf3](https://github.com/Endika/esku/commit/f3afdf36455155ee357c512ea60cfc7ad0ba9480))

## [1.17.0](https://github.com/Endika/esku/compare/v1.16.2...v1.17.0) (2026-09-23)


### Features

* redesign the reading screen as a camera viewfinder ([8f4d47a](https://github.com/Endika/esku/commit/8f4d47a7473dcb19aa1ad03a9bb0be333dcfd297))

## [1.16.2](https://github.com/Endika/esku/compare/v1.16.1...v1.16.2) (2026-09-16)


### Bug Fixes

* **deps:** bump sharp to 0.35.4 ([60a7831](https://github.com/Endika/esku/commit/60a7831672268a7b3d892a611acde28791e008c3))

## [1.16.1](https://github.com/Endika/esku/compare/v1.16.0...v1.16.1) (2026-09-10)


### Documentation

* describe esku as sign recognition, not translation ([5377685](https://github.com/Endika/esku/commit/537768505080b211024ebe176456e0347ed141e5))

## [1.16.0](https://github.com/Endika/esku/compare/v1.15.2...v1.16.0) (2026-08-27)


### Features

* let the model declare which class means nobody is signing ([c56a96b](https://github.com/Endika/esku/commit/c56a96b714af006d7b486c7dfe018472dbec6228))
* spend the room the abstention freed on recall, gate 0.60 to 0.45 ([906292b](https://github.com/Endika/esku/commit/906292b81a3c13436816a7279cb8300fef98dac4))


### Bug Fixes

* stop writing the model's own silence class as if it were a word ([16f3187](https://github.com/Endika/esku/commit/16f3187b536ff9a6b5b9afa54cca6e2db2f85ed8))


### Documentation

* correct the pause-babble figure and say why the gate could come down ([ce7625e](https://github.com/Endika/esku/commit/ce7625eab0171b821fcafb16dc40945775420d1c))
* say that one of the 287 classes is not a sign ([bf4a35c](https://github.com/Endika/esku/commit/bf4a35c099b9351d7bfe8c9e45078a71ff3fa361))

## [1.15.2](https://github.com/Endika/esku/compare/v1.15.1...v1.15.2) (2026-08-26)


### Documentation

* say why starred glosses leave training but stay in the score ([bfe212d](https://github.com/Endika/esku/commit/bfe212d1bb755400462794472760262eaa2d4717))

## [1.15.1](https://github.com/Endika/esku/compare/v1.15.0...v1.15.1) (2026-08-26)


### Bug Fixes

* read the hand that is moving, since the wrong one poisons the whole sequence ([5a5f469](https://github.com/Endika/esku/commit/5a5f469502d88b59b159749611a480134b1633d8))


### Documentation

* record where each corpus archive comes from, so deleting it is reversible ([ae8b742](https://github.com/Endika/esku/commit/ae8b742bce6856af1261690efb87e0e2d2690d2d))

## [1.15.0](https://github.com/Endika/esku/compare/v1.14.4...v1.15.0) (2026-08-26)


### Features

* read fingerspelling with a GRU trained on real continuous spelling ([f68c8e0](https://github.com/Endika/esku/commit/f68c8e09dc416c14035f09d20ecb3ff36d1bb538))
* replace the handshape table with a model trained on real fingerspelling ([99f5aba](https://github.com/Endika/esku/commit/99f5abac1e74a61d48783c8d16df8e0f2e5e3697))

## [1.14.4](https://github.com/Endika/esku/compare/v1.14.3...v1.14.4) (2026-08-26)


### Bug Fixes

* lower the window floor, which the coarticulated model turned into a gain ([bd4974f](https://github.com/Endika/esku/commit/bd4974f79d8591e39b29b80829110161f9c0204d))
* raise the window gate, since shorter windows also write into pauses ([3aef209](https://github.com/Endika/esku/commit/3aef209e084eaa93af678f0824b125977d2f9bf3))

## [1.14.3](https://github.com/Endika/esku/compare/v1.14.2...v1.14.3) (2026-08-21)


### Bug Fixes

* retrain on one handedness convention, which the app has been contradicting ([edc8427](https://github.com/Endika/esku/commit/edc842766db5171cdedd1803bf8d75ba005772ac))
* stop inverting SWL-LSE's handedness, which contradicted the other corpus ([1feeef7](https://github.com/Endika/esku/commit/1feeef790fd8460ec8dd75d67288bc54c6329e35))


### Documentation

* record the handedness belief that was wrong in four places ([5d4e1f8](https://github.com/Endika/esku/commit/5d4e1f883d6f02bce420ac2109623c5161395997))

## [1.14.2](https://github.com/Endika/esku/compare/v1.14.1...v1.14.2) (2026-08-21)


### Bug Fixes

* read the mirror from the body, since the front camera is not mirrored ([6e13981](https://github.com/Endika/esku/commit/6e1398172e4e89dbc37311a115a84cc10dfd570b))

## [1.14.1](https://github.com/Endika/esku/compare/v1.14.0...v1.14.1) (2026-08-21)


### Performance

* run the face detector once a second, not once a frame ([273ff5b](https://github.com/Endika/esku/commit/273ff5b5e89176d0ef2864a37b8e69def3558a8b))


### Documentation

* say plainly that nothing leaves the device, and credit both corpora ([e3df75f](https://github.com/Endika/esku/commit/e3df75f09afbaaefb708d56b3f025668d2fe518a))

## [1.14.0](https://github.com/Endika/esku/compare/v1.13.1...v1.14.0) (2026-08-20)


### Features

* recognise continuous signing, by training on co-articulated signs ([0749876](https://github.com/Endika/esku/commit/074987631115796e86b5209f145737f0b50fe6b5))


### Bug Fixes

* format the parity fixture, which Biome wraps and the exporter does not ([9656532](https://github.com/Endika/esku/commit/96565324ba6224c14148111c11305bc1efb6027a))


### Documentation

* document the LSE-Health benchmarks and what not to rediscover ([908462d](https://github.com/Endika/esku/commit/908462dbed0e9b3fac7d70c94003bbeddfb71530))
* license the weights apart from the code, since one corpus is non-commercial ([e7d0be9](https://github.com/Endika/esku/commit/e7d0be992f7e1c6be49ff6ba0a127b7ed3afaa4d))
* state the scope of the continuous figure, which does not extrapolate ([7841f3d](https://github.com/Endika/esku/commit/7841f3dac65e1ebfbeb93b21fed0c6585c6b0efd))

## [1.13.1](https://github.com/Endika/esku/compare/v1.13.0...v1.13.1) (2026-08-14)


### Documentation

* stop crediting the face block with a gain that was one lucky seed ([978c4b4](https://github.com/Endika/esku/commit/978c4b49f42b26b466233e15788fcd2c746cc9d0))

## [1.13.0](https://github.com/Endika/esku/compare/v1.12.0...v1.13.0) (2026-08-14)


### Features

* measure what each vision model costs per frame ([#59](https://github.com/Endika/esku/issues/59)) ([535a736](https://github.com/Endika/esku/commit/535a7365981434ed13012fe0636f52922aeb95b7))

## [1.12.0](https://github.com/Endika/esku/compare/v1.11.0...v1.12.0) (2026-08-07)


### Features

* **ui:** plegar la portada y dejar la barra de acciones en una fila ([#56](https://github.com/Endika/esku/issues/56)) ([a62d3cc](https://github.com/Endika/esku/commit/a62d3cc96bd059cc99d6438205ca93595d6f2632))

## [1.11.0](https://github.com/Endika/esku/compare/v1.10.2...v1.11.0) (2026-08-07)


### Features

* draw the icon as a hand mid-sign, since a still palm is not a sign ([d7804e2](https://github.com/Endika/esku/commit/d7804e29c16eb3dae0fdc3b9a7195dc783ad3701))

## [1.10.2](https://github.com/Endika/esku/compare/v1.10.1...v1.10.2) (2026-08-07)


### Bug Fixes

* measure sign windows in time, so recognition survives any frame rate ([f4ff381](https://github.com/Endika/esku/commit/f4ff38171a4bce34a631a02e60c4abf55ad25105))

## [1.10.1](https://github.com/Endika/esku/compare/v1.10.0...v1.10.1) (2026-08-06)


### Bug Fixes

* stop cancelling Pages deploys, which blocks the deployment queue ([#51](https://github.com/Endika/esku/issues/51)) ([917438a](https://github.com/Endika/esku/commit/917438add3a7ba82fc20f7782c26c881ecfa35ff))

## [1.10.0](https://github.com/Endika/esku/compare/v1.9.3...v1.10.0) (2026-08-06)


### Features

* give the camera its own layout so no control needs a scroll ([#49](https://github.com/Endika/esku/issues/49)) ([488f1bf](https://github.com/Endika/esku/commit/488f1bfe51d2eb881fd15ad066c629c5c23b7e84))

## [1.9.3](https://github.com/Endika/esku/compare/v1.9.2...v1.9.3) (2026-08-06)


### Bug Fixes

* lower the window confidence floor to the value that was actually measured ([#45](https://github.com/Endika/esku/issues/45)) ([87d1a07](https://github.com/Endika/esku/commit/87d1a07e798a914df4ef0788d41224dfdac24781))

## [1.9.2](https://github.com/Endika/esku/compare/v1.9.1...v1.9.2) (2026-08-06)


### Bug Fixes

* close sign windows on deceleration instead of waiting for stillness ([#43](https://github.com/Endika/esku/issues/43)) ([26e4f86](https://github.com/Endika/esku/commit/26e4f86f69dcf5600091f73876a62d9fc2f4c519))

## [1.9.1](https://github.com/Endika/esku/compare/v1.9.0...v1.9.1) (2026-08-06)


### Bug Fixes

* compare the feature vector against medians, not poisoned means ([#41](https://github.com/Endika/esku/issues/41)) ([8b66f6d](https://github.com/Endika/esku/commit/8b66f6dade286ccb1bced3e5170a71f6f6d03568))

## [1.9.0](https://github.com/Endika/esku/compare/v1.8.0...v1.9.0) (2026-08-06)


### Features

* report the feature vector the model was actually fed ([#39](https://github.com/Endika/esku/issues/39)) ([024723d](https://github.com/Endika/esku/commit/024723d0030ee08c2a7c5dcbdb38fb100c55fe0a))

## [1.8.0](https://github.com/Endika/esku/compare/v1.7.6...v1.8.0) (2026-08-06)


### Features

* show what the pipeline did when no word appears ([#37](https://github.com/Endika/esku/issues/37)) ([44a55fc](https://github.com/Endika/esku/commit/44a55fcd2b024ba38ac36dc61b09cc6ea4445905))

## [1.7.6](https://github.com/Endika/esku/compare/v1.7.5...v1.7.6) (2026-08-05)


### Bug Fixes

* stop discarding finished signs while the classifier is busy ([e35c899](https://github.com/Endika/esku/commit/e35c899cd833f676e89b5bb8c1ef9bd5a5e0c25c))

## [1.7.5](https://github.com/Endika/esku/compare/v1.7.4...v1.7.5) (2026-08-05)


### Bug Fixes

* report disk size instead of gzip transfer size ([ec14438](https://github.com/Endika/esku/commit/ec1443878bb248c66ed1480b1ff737fa48f1b94c))

## [1.7.4](https://github.com/Endika/esku/compare/v1.7.3...v1.7.4) (2026-08-05)


### Bug Fixes

* cache the wasm runtime so offline actually works ([0daeeb9](https://github.com/Endika/esku/commit/0daeeb938833c977e1b6e400a207fb54107e4035))

## [1.7.3](https://github.com/Endika/esku/compare/v1.7.2...v1.7.3) (2026-08-05)


### Bug Fixes

* tune segmentation to match training and correct the engine size ([57a0949](https://github.com/Endika/esku/commit/57a09495f3765b53e4f96676d68560615bc074dc))

## [1.7.2](https://github.com/Endika/esku/compare/v1.7.1...v1.7.2) (2026-08-05)


### Bug Fixes

* stop drawing pose landmarks the model never saw ([27cfdb2](https://github.com/Endika/esku/commit/27cfdb29a71baa3e3f81adcfd55af98c016ee874))

## [1.7.1](https://github.com/Endika/esku/compare/v1.7.0...v1.7.1) (2026-08-05)


### Bug Fixes

* recognise signing that never pauses ([1591ebe](https://github.com/Endika/esku/commit/1591ebe3d1fcb16d05038d0e758e813168ff8408))

## [1.7.0](https://github.com/Endika/esku/compare/v1.6.0...v1.7.0) (2026-08-05)


### Features

* read torso, head and face to recognise signs better ([99d79c7](https://github.com/Endika/esku/commit/99d79c766632073e9f34c585c594beed7791dfe0))

## [1.6.0](https://github.com/Endika/esku/compare/v1.5.0...v1.6.0) (2026-08-05)


### Features

* show face, neck, torso and arms tracking on camera ([a700811](https://github.com/Endika/esku/commit/a700811bc04383cc609456ee867563d6f8ee26a1))

## [1.5.0](https://github.com/Endika/esku/compare/v1.4.0...v1.5.0) (2026-08-05)


### Features

* read signs from the rear camera too ([3e974f4](https://github.com/Endika/esku/commit/3e974f447ee50541f243eac515f407c92d696149))

## [1.4.0](https://github.com/Endika/esku/compare/v1.3.0...v1.4.0) (2026-08-05)


### Features

* recognise 238 LSE signs with a trained model ([ab4e20a](https://github.com/Endika/esku/commit/ab4e20ac151ba50bea73b6d05d3765e485d989f0))

## [1.3.0](https://github.com/Endika/esku/compare/v1.2.0...v1.3.0) (2026-08-05)


### Features

* let the user download and free the cached engine ([5f58558](https://github.com/Endika/esku/commit/5f5855894dc25e49b452f652b6856403f5ee9e38))

## [1.2.0](https://github.com/Endika/esku/compare/v1.1.0...v1.2.0) (2026-08-05)


### Features

* teach the app your own signs and recognise them offline ([2fb4fb7](https://github.com/Endika/esku/commit/2fb4fb73c7eb24587250661812d0369bf686be48))

## [1.1.0](https://github.com/Endika/esku/compare/v1.0.0...v1.1.0) (2026-08-05)


### Features

* draw the tracked hand skeleton over the camera ([2f4dfc8](https://github.com/Endika/esku/commit/2f4dfc84fbccbd4abc28ce522a789e8b4f2b4137))

## 1.0.0 (2026-08-05)


### Features

* read fingerspelled LSE letters from the camera ([0d07c31](https://github.com/Endika/esku/commit/0d07c31b46ce1b31f1672b506764c8629bbb95a0))
* scaffold Esku sign-language-to-text PWA with hexagonal domain ([8d108c5](https://github.com/Endika/esku/commit/8d108c591fde954ec75f59e2902c2944141d21ca))


### Bug Fixes

* **deps:** override sharp to clear inherited libvips CVEs ([9d1cf2f](https://github.com/Endika/esku/commit/9d1cf2f02e1b58482bc31795aee0b0f6f8672c24))
