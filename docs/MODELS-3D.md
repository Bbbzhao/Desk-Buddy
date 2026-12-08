# 3D 小人：开源模型调研 + 样张说明

> 2026-12-08 试水。样张页：`http://127.0.0.1:4123/web/proto3d.html`（拖拽转视角、滚轮缩放）。
> 这一步只是验证「带骨骼的现成模型 + 参数化摆姿势」可不可行，**还没接进 App**。

## 结论先说

可行，而且比手写 canvas 3D 强得多：

- 现成角色自带衣服、头发、鞋子、五官，转任何角度都是同一个人，不用为「背面视角」单独画一套。
- 姿势用「关节方向」描述（`upperL/foreL/thighL/...` 都是世界坐标里的方向向量），换模型不用改动作参数。
- 肌群高亮不用叠加几何体，直接给身体材质注入顶点属性（主练红 / 协同黄），跟着姿势走。
- 一个角色约 0.75MB（glb），three.js 0.75MB，都可以本地放，不联网。
- 代价：每个动作要调参数（推胸这次调了 4 轮才顺），弹力带这种「绕到背后」的东西还是会被身体挡住。

## 用到的模型

| 模型 | 来源 | 授权 | 体积 | 骨骼 | 备注 |
| --- | --- | --- | --- | --- | --- |
| 休闲男 / 休闲男 2 / 休闲女 | [Quaternius Modular Characters](https://quaternius.com/packs/modularcharacters.html)（镜像 [trebeljahr/quaternius-showcase](https://github.com/trebeljahr/quaternius-showcase)） | CC0 | 0.74–0.79MB | 19 根，无手指 | 卫衣 + 牛仔裤，最像办公室的人 |
| 工人 / 冒险者 / 沙滩 / 农夫 / 西装 | 同上 | CC0 | 0.65–1.24MB | 同上 | 换装即换人，工装/西装都有 |
| Xbot / Soldier | [three.js examples](https://github.com/mrdoob/three.js/tree/r160/examples/models/gltf) | three.js 仓库自带（模型来自 Mixamo） | 2.1 / 2.8MB | Mixamo 全套，带手指 | 动画资源最全，但长相偏「人台 / 士兵」 |
| 平台跳跃角色 | Quaternius Platformer Pack | CC0 | 0.14 / 0.44MB | 简化 | 太卡通，做不了力量动作 |

`npm run models`（`node tools/fetch-models.mjs`）会把上面这些下到 `models/`。

## GitHub 上还能找到什么

按「能不能直接商用 + 能不能进 three.js」筛过一遍：

| 项目 | 是什么 | 授权 | 适合度 |
| --- | --- | --- | --- |
| [Quaternius 系列](https://github.com/trebeljahr/quaternius-showcase) | 几十套低多边形角色，同一套骨骼，含 [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html)（走路/拉伸/挥拳等 100+ 动作） | CC0 | ★★★★★ 首选 |
| [three.js examples/models](https://github.com/mrdoob/three.js/tree/r160/examples/models/gltf) | Xbot、Soldier、Michelle 等 Mixamo 骨骼角色 | MIT 仓库 / 模型来自 Mixamo（免费但非开源） | ★★★★ 骨骼最全，长相一般 |
| [KhronosGroup/glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) | 官方 glTF 测试资产：CesiumMan、RiggedFigure、Fox | 各模型单独标注（多为 CC-BY） | ★★ 只适合测渲染 |
| [MakeHuman](https://github.com/makehumancommunity/makehuman) | 参数化捏人软件，导出 glTF/FBX | 代码 AGPL，**导出的模型 CC0** | ★★★★ 想统一长相/体型时自己捏 |
| [pixiv/three-vrm](https://github.com/pixiv/three-vrm) | 在 three.js 里加载 VRM 虚拟形象 | MIT（库），模型看各自 VRM 授权 | ★★★ 二次元风，和现在的手绘风格更搭 |
| VRoid Studio | 捏二次元角色，导出 VRM | 免费，模型可商用 | ★★★ 同上，捏脸 10 分钟一个 |
| Ready Player Me | 网页捏人 + 托管 glb | 免费额度，需联网 | ★★ 要外部服务，桌面小工具不合适 |
| SMPL / SMPL-X | 学术人体参数化模型 | 研究授权，**不可商用** | ✗ |
| Mixamo 官网 | 角色 + 动作库 | 免费，需账号；不能二次分发模型 | ★★★ 只借动作 |

## 样张里已经跑通的

- 姿势引擎：`aim(bone, child, 世界方向)` 逐节对准，模型缩放/朝向无关；左右镜像按骨骼实际所在的一侧自动判断（Quaternius 的 `.L` 在 +X，Mixamo 的 `LeftArm` 在 −X，都兼容）。
- 三个动作：坐姿推胸 / 坐姿划船 / 坐姿卷腹，各自有静止和峰值两套方向，按 2.8s 循环插值。
- 弹力带：三条走法 —— `back`（绕到背后，推胸）、`feet`（踩在脚下，划船/卷腹），圆柱拼段落，跟着手一起动。
- 肌群高亮：给每个顶点算「离哪块肌肉的锚点最近」，写进 aPri / aSec 属性，shader 里加自发光。红色主练、琥珀色协同。
- 凳子按髋高自动搭，脚落地上再量髋高，所以坐姿不会浮空。
- 视角按钮：正面 0° / 斜角 40° / 侧面 90° / 背面 180°，鼠标拖拽任意角度。

## 还没解决的

- **手**：模型没有手指骨骼，手是张开的手掌，握带子看着像摊手。要么换带手指的 Mixamo 骨架，要么给手骨加个固定的握拳旋转。
- **弹力带被挡**：绕到背后的带子，从正面基本看不见。真实情况就是这样，但演示不好看，可能需要「带子半透明」或「只在背后画一段」。
- **每个动作都要调**：12 个动作意味着 12 组方向向量 × 若干轮目测。
- **文件体积**：一个角色 0.75MB，12 个动作共用同一个角色，所以总量还行；如果要做「不同体型」就得加模型。
- 表情、眨眼、呼吸起伏还没有。