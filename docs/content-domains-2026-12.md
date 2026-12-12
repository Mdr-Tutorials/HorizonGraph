# 2026-12-12 P0–P5 全栈拓扑补齐与六大核心方向系统性扩充

本批基于 v4.0 全局拓扑重构（ADR-0037）后的全库审计结论，通过并行多批次扩充系统性补齐了 HorizonGraph 知识图谱在 **拓扑锚点与极薄生态/本体（P0）、数据工程与数据库（P1）、多模态与后训练 AI 工程（P2）、操作系统/底层架构与构建运维工具链（P3）、现代密码学/音视频/图形与前端协作（P4）、以及计算机先驱/经典教材/名校公开课（P5）** 六大方向的核心缺口。

全库数据节点从 `4,082` 增至 `4,304`（净新增 **222** 个规范数据节点，实质扩写合并 `column-store` 1 个存量节点，并更新 **143** 个存量节点的交叉语义边、生态归属与历史分类瑕疵），语义边从 `7,966` 增至 `9,285`（`+1,319` 条）。全库 `无产业主体生态` 从 `6` 降至 **`0`**，`LCC` 保持 **`100%`**（`孤点 0`），均度由 `3.77` 提升至 `4.17`，均值最短路从 `6.86` 缩短至 `6.39`。

全部新增节点遵循 Schema v4.0.0 与中文唯一正本规范：`summary` 严格控制在 50 字符以内，正文均包含核心机制与权威一手参考链接，标注 `origin: "ai_draft"`、`last_reviewed: "2026-12-12"`，无任何契约膨胀（本体 `188`、生态 `73`、领域 `109`、关系 `24` 均保持稳定）。

---

## 一、六大扩充批次概览

### P0-A｜极薄生态锚点与产业主体补齐（30 节点）
- **WebAssembly 生态**：`bytecode-alliance`、`wasmtime`、`wasmer`、`emscripten`、`wasm-component-model`
- **RISC-V 生态**：`risc-v-international`、`sifive`、`t-head`、`chisel-hdl`
- **Ruby / PHP / Rust 生态**：`yukihiro-matsumoto`、`david-heinemeier-hansson`、`shopify`、`rasmus-lerdorf`、`php-foundation`、`rust-foundation`、`serde`、`rayon`、`bevy`、`rustc`、`rust-analyzer`、`clippy`
- **Unreal / Unity / HarmonyOS 生态**：`unreal-nanite`、`unreal-lumen`、`unreal-blueprints`、`unity-dots`、`il2cpp`、`openharmony`、`arkui`、`arkcompiler`、`cangjie-lang`

### P0-B｜高频引用标准组织、顶尖高校、MaaS 与稀疏指标（24 节点）
- **标准组织与学术机构**：`whatwg`、`iso`、`nist`、`acm`、`mit-university`、`stanford-university`、`uc-berkeley`、`carnegie-mellon-university`、`tsinghua-university`、`peking-university`、`eth-zurich`
- **MaaS 模型即服务平台**：`openai-api`、`anthropic-api`、`amazon-bedrock`、`google-vertex-ai`、`aliyun-bailian`、`deepseek-api`
- **推荐与量化核心指标**：`click-through-rate`、`conversion-rate`、`mean-reciprocal-rank`、`sortino-ratio`、`calmar-ratio`、`information-ratio`、`value-at-risk`

### P1｜数据工程与数据库（29 新节点 + 1 存量实质扩写）
- **概念与存储引擎**：`olap`、`oltp`、`htap`、`innodb`、`wiredtiger`、`lmdb`（原拟新增的 `columnar-storage` 合并扩写至既有稳定 ID `column-store` 以杜绝同义实体分裂）
- **云数仓、查询引擎与湖仓**：`google-bigquery`、`amazon-redshift`、`trino`、`polars`、`apache-datafusion`、`apache-hudi`、`apache-paimon`
- **流处理与编排**：`debezium`、`dagster`、`prefect`、`nats`、`redpanda`
- **分布式、Serverless 与向量数据库**：`foundationdb`、`yugabytedb`、`google-spanner`、`supabase`、`neon-db`、`vitess`、`valkey`、`pgvector`、`faiss`、`weaviate`、`pinecone`

### P2｜多模态 AI、后训练/推理机制、AI 工具链与权威评测（33 节点）
- **多模态与语音模型/产品**：`openai-whisper`、`sora`、`google-veo`、`midjourney`、`flux-model`、`runway-gen`、`suno`、`elevenlabs`
- **后训练、架构与量化加速机制**：`supervised-fine-tuning`、`grpo`、`rlvr`、`test-time-compute`、`multi-head-latent-attention`、`fp8`、`awq-quantization`、`gptq`、`prefix-caching`
- **训练、Agent 与可观测生态**：`pytorch-fsdp`、`ray-framework`、`apple-mlx`、`unsloth`、`verl`、`litellm`、`weights-and-biases`、`dspy`、`pydantic-ai`、`vercel-ai-sdk`
- **权威基准数据集与评测平台**：`gpqa`、`arc-agi`、`livecodebench`、`chatbot-arena`、`humanitys-last-exam`、`terminal-bench`

### P3｜操作系统、底层硬件、构建系统与云原生工具链（48 节点）
- **OS、文件系统与内核/固件机制（P3-A，30 节点）**：`freebsd`、`openbsd`、`alpine-linux`、`sel4`、`xfs`、`ntfs`、`apfs`、`f2fs`、`mmap`、`futex`、`rcu`、`iommu`、`uefi`、`acpi`、`memory-ordering`、`mesa-3d`、`pipewire`、`cranelift`、`lld`、`mold-linker`、`address-sanitizer`、`libfuzzer`、`amd-rocm`、`opencl`、`spir-v`、`ucie`、`ddr5`、`aws-trainium`、`nvidia-gb200`、`apple-m4`
- **构建系统、包管理、IaC、可观测与代理（P3-B，18 节点）**：`cmake`、`bazel`、`meson`、`ninja-build`、`nix-package-manager`、`uv-python`、`python-poetry`、`conda`、`opentofu`、`pulumi`、`crossplane`、`jaeger`、`grafana-loki`、`sentry`、`haproxy`、`traefik`、`caddy`、`tailscale`

### P4｜现代密码学、音视频编解码、实时图形与 Web/Local-First（34 节点）
- **现代密码学与零信任**：`ml-kem`、`ml-dsa`、`ed25519`、`x25519`、`chacha20-poly1305`、`hkdf`、`zk-stark`、`mtls`、`spiffe`、`passkeys`
- **音视频编解码与容器**：`h265-hevc`、`mp4`、`webm`、`aac`、`flac`、`mpeg-dash`、`avif`、`jpeg-xl`
- **实时图形与神经渲染**：`path-tracing`、`3d-gaussian-splatting`、`nerf`、`nvidia-dlss`、`amd-fsr`、`skia`、`wgpu`
- **Web 布局/存储、CRDT 与跨端**：`figma`、`css-flexbox`、`css-grid`、`indexeddb`、`opfs`、`yjs`、`automerge`、`local-first-software`、`kotlin-multiplatform`

### P5｜计算机先驱、历史语言、经典教材与世界名校公开课（24 节点）
- **计算机先驱与工程领袖（13 人）**：`edsger-dijkstra`、`robert-tarjan`、`tony-hoare`、`claude-shannon`、`barbara-liskov`、`alan-kay`、`niklaus-wirth`、`martin-kleppmann`、`martin-fowler`、`kent-beck`、`mitchell-hashimoto`、`demis-hassabis`、`fei-fei-li`
- **历史关键语言桥梁（1 节点）**：`pascal`（衔接 `niklaus-wirth`、`eth-zurich`、`iso` 与 `delphi` 血缘脉络）
- **经典教材（3 本）**：`dragon-book`、`taocp`、`gof-design-patterns`
- **名校公开课（7 门）**：`cmu-15-445`、`mit-6-s081`、`stanford-cs231n`、`stanford-cs336`、`berkeley-cs61a`、`berkeley-cs61b`、`nand2tetris`

---

## 二、存量节点质量修复与拓扑缝合

- 合并重复候选概念 `columnar-storage` 至既有稳定 ID `column-store` 并实质扩写其定义与语义边。
- 修复 `ruby-on-rails-framework` 原误挂 `ai-and-agent-framework` 的本体错误，归正为 `web-backend-framework`。
- 补齐 `ruby`、`php`、`laravel`、`microsoft`（`wsl-ecosystem`、`dev-container-ecosystem`）、`docker-inc`（`dev-container-ecosystem`）的生态声明，使全图 `无产业主体生态` 归零。
- 为 143 个存量节点补齐规范方向的 `developed_by`、`stewarded_by`、`founded_by`、`implements`、`uses`、`evolved_from` 及字典序规范对称边（如 `deepseek-r1`/`v3` → `grpo`/`rlvr`/`multi-head-latent-attention`/`fp8`，`html`/`dom`/`fetch-api` → `whatwg`，`dijkstra`/`tarjan-algorithm`/`quick-sort`/`information-theory`/`ddia`/`hashicorp`/`alphafold`/`imagenet` → 对应先驱人物）。
