# 空间智绘

打开 ../../outputs/空间智绘.html 即可使用。图纸和影像在本机浏览器内处理。

## 使用

在右侧导入 DWG、DXF 或图片。选择照片后在图上点击拍摄位置，拖动范围框和手柄调整方向与视野。选择视频后逐点绘制路线，点击完成。右侧可填写备注。滚轮缩放视图，右键拖动平移平面图或 3D 视图，按住 Ctrl 再用左键拖动可框选多个对象，按 Delete 或 Backspace 键、或点击画布上方的删除按钮批量删除。按 Ctrl+Z 可撤销上一步操作（最多 20 步）。

使用画墙或提取墙线工具建立墙体，校准比例和墙高后切换到 3D。选中墙体后可拖动墙体移动、拖动两端端点调整位置，点击墙体旁的红色 × 或按 Delete 键可删除。在“打开项目”列表中可删除本机保存的项目。导出空间包可保存图纸、素材、模型与 AI 空间数据。

DWG 解析由 LibreDWG 提供。部分版本或特殊对象可能无法转换，可提供 DXF 或图片作为备用。图像格式取决于浏览器支持，常见 TIFF 由内置解码器处理。

## 构建

在 studio 目录执行 node build.mjs。首次构建前在 dwg-reader 目录执行 npm ci。

## DWG 验证

在 dwg-reader 目录执行 node verify.mjs。公开示例来自 https://github.com/LibreDWG/libredwg/blob/master/test/test-data/example_2000.dwg 。示例 SHA-256 为 34574244d7556d1ef7b437443d9b3d1ad8662e1c669c42d80cff6a8a19799be9。

组件许可见 THIRD_PARTY_NOTICES.md 和 dwg-reader/COPYING-GPL-3.0.txt。
