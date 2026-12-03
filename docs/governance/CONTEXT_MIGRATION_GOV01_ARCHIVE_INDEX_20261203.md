# GOV-01｜Pokémon Sleep 協作規範封存索引（候選，不是現行 Roadmap）
- Owner 2026-12-03 已同意方案 C 與六階段治理遷移。這是規範封存／讀取分層，不是新增產品 Gate 或授權。
- 封存來源：本對話可取得的完整十節有效專案指令文字（手工轉錄；未取得 ChatGPT 原始設定匯出 bytes，不能聲稱原始二進位一致）；Primary Writer prompt 由實際 API 取得、逐字讀回一致。
- 原規範仍生效；最新 Owner 決策與安全優先，其餘正式權威順序不變。方案 C 的任務派發不撤銷安全條件。GOV-02 驗收與合法切換、GOV-03 Owner 儲存確認前，不啟用永久精簡設定。
- 基線 Main: ecc8236c2e9eb09a2283c4650749b287c35cd946；產品 Draft PR #914 head 60bb786a37ec6216095bba409c5eaa5c0e77173f；治理分支 governance/context-migration-20261203；不開競爭 PR、不改產品分支或 main。

| 規範主題 | 原文版本／位置 |
|---|---|
| 使命、權威、fresh-read | Agent V1 封存 §1–3 |
| 唯一 Writer／STOP／授權 | §4 |
| 優先序／狀態機 | §5 |
| Checkpoint schema／跨輪恢復 | §6 |
| GitHub 交付／玩家與 Public Master／SQLite／Migration／狀態 | §7 |
| 停滯、能力分級、24h 驗收 | §8–9 |
| 回覆、交接、Owner | §10 |

- 完整舊版：`docs/governance/POKEMON_SLEEP_COLLABORATION_AGENT_V1_ARCHIVE_20261203.md` Blob `014d38d7bc522e638bb93da8cd1338aa762e020f`（121 lines, 14522 UTF-8 bytes）；同 tree 不可變 Blob 入口。
- 排程設定原文：`docs/governance/PRIMARY_WRITER_PROMPT_ARCHIVE_20261203.md` Blob `e01b06f98c1e8212b3454e471e74eac30e185559`（19 lines, 9242 UTF-8 bytes）。
- Primary Writer `6abe5983f79c8191bd8702773e1cbd4c`、STOP `6abe5ded9b5081919b875203f18aae7c`，每小時 :55 Asia/Taipei，保持原設定與授權。
- 正式原文（main Commit ecc8236c2e9eb09a2283c4650749b287c35cd946）：
  - `docs/Pokemon_Sleep_Roadmap_PR_Issue_Closure_Audit_20261013.md` Blob d1214dbe8d090b7dda037200b8827a2991ab9c3a
  - `docs/Pokemon_Sleep_UI_API_DB_Feature_Architecture_Tree_20261013.md` Blob afa63c2861585a85681228088e1dc316350f86b7
  - `docs/PROJECT_GATE_ROADMAP.md` Blob e23810facf7c91c103ff4cf49e4399a6ba4efece
- PR 候選原文（Commit 60bb786a37ec6216095bba409c5eaa5c0e77173f）：
  - Roadmap 7a4e410ced93e1a30af354d0bad1cae35860e5a1
  - Architecture 14e5f5b684f464870cc2cbb93bf2e83588ca946f
  - Index 7420e70babd551b8b504acba23a6bb0fa37ca656
- GOV-02 必須區別 main 已驗收與 Draft 候選；保留全部原文，不將 CI PASS 誤判為產品結案。
