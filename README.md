# PaperRead-tool（纸译）

在原版 PDF 里双击英文单词，或拖选短语和句子。点击选区旁的「翻译」，右侧会显示英文原文和可复制的简体中文译文。

## 本地运行

需要 Node.js 22.13+ 或 Node.js 24+。在项目目录执行：

```powershell
npm install
npm run dev
```

打开终端显示的本地地址，通常是 `http://127.0.0.1:5173`。启动时会加载英文示例，在第一页划选 **Slow reading makes room for questions.** 即可试用演示翻译。「打开 PDF」支持选择本地文件，也可把文件拖入阅读区。

## 接入 DeepSeek

将 `.env.example` 复制为项目根目录的 `.env`，在 `DEEPSEEK_API_KEY` 中填入有效密钥，然后重启服务。默认模型为 `deepseek-flash`。页面顶部显示「DeepSeek 已配置」时，可以在 PDF 中选取任意英文文本发起翻译。

PDF 文件由浏览器读取，只有选中的英文会发送给翻译接口。API Key 由本地后端读取。

## 构建运行

```powershell
npm run build
npm start
```

构建版默认地址是 `http://127.0.0.1:4173`。首版支持有文本层的 PDF 和同页跨行选区，每次最多 3000 字符。纯图片扫描件需先做 OCR。没有密钥时，内置示例中的指定词句可使用演示译文。
