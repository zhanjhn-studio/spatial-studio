# 第三方组件

DWG 解析使用 @mlightcad/libredwg-web 0.9.17 和 GNU LibreDWG，按 GPL-3.0 发布。
随附 GPL-3.0 许可证文本。源码及构建说明见以下上游项目。

- https://github.com/mlightcad/libredwg-web
- https://www.gnu.org/software/libredwg/
- https://www.gnu.org/licenses/gpl-3.0.html

DXF 解析使用 dxf-parser（MIT，开源 dxf-viewer 的解析内核），源码随附于 vendor/dxf-parser.js。

- https://github.com/gdsestimating/dxf-parser

PDF 渲染使用 PDF.js（Apache-2.0），源码随附于 vendor/pdfjs/。

- https://github.com/mozilla/pdf.js

项目内的 dwg-reader/entry.js 和 dwg-reader/build.mjs 用于将解析器打包到离线页面。
构建使用 npm install 和 node build.mjs。分发含解析器的成品时请保留许可证及相应源码资料。
