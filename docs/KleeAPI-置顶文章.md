**用 DeepSeek V4 Flash 给 1,000 篇文章生成摘要，API 费用大约多少？**

**约 0.10 美元。** 这是我用自己搭的 AI 中转站 [KleeAPI](https://kleeapi.duckdns.org/) 的当前标价算出来的，假设每篇输入 2,000 个 Token、输出 500 个 Token。

[查看实时价格与可用模型 →](https://kleeapi.duckdns.org/pricing)　｜　[注册 KleeAPI →](https://kleeapi.duckdns.org/sign-up)

## 同一批文章，换个模型要花多少？

假设这 1,000 篇文章合计输入 200 万个 Token，输出 50 万个 Token。按 [KleeAPI 模型广场](https://kleeapi.duckdns.org/pricing) 展示的标准价格，账单可以这样算。

| 模型 | 输入费用 | 输出费用 | 合计 |
| --- | ---: | ---: | ---: |
| DeepSeek V4 Flash | $0.05 | $0.05 | **$0.10** |
| DeepSeek V4 Pro | $0.12 | $0.12 | **$0.24** |

这是按固定用量做的估算。文章篇幅、提示词和实际输出长度都会影响费用，部分模型还会分时调价。调用前可以在模型广场查看当前价格和适用分组。

## 一个 API 地址，随时换模型

如果是我来给博客批量补摘要，我会先挑 10 篇最难概括的长文，让 Flash 和 Pro 各写一版。看哪一版保留了关键结论、读起来更像自己写的，再决定剩下的 990 篇交给谁。

在 KleeAPI 上做这次对比，**同一段代码，改个模型名就能再跑一遍**。这两个模型都支持 Chat Completions 和 Responses 接口。

想试试其他模型？站内目前列出了 **47 个模型**，包括 OpenAI、DeepSeek、智谱、MiniMax 等。用 Cherry Studio 聊天，或给自己的博客、脚本和应用接入 AI，都可以从同一个入口开始。

**[打开 KleeAPI 模型广场，挑一个模型试试 →](https://kleeapi.duckdns.org/pricing)**

[创建账户](https://kleeapi.duckdns.org/sign-up)　｜　[进入控制台](https://kleeapi.duckdns.org/dashboard)
