# GOV-02｜原文基線、Locator 與最小讀取契約（未切換候選）

本文件不是新 Roadmap、Architecture、Navigation 或正式授權。現行三份 canonical 完整保留；新 Owner 決策與 live GitHub 證據仍優先。GOV-01 封存 Commit `57d8f5e454d428f6bf33c80b6994cfab1bf71afb`，原規範與 Writer prompt 可精確回查。

## A. 原文驗證
以實際 fetch_file 全文在工具端轉 UTF-8，獨立 SHA1("blob " + byte_count + NUL + bytes)，先驗 SHA1 abc 標準向量，再核 6 個 blob 與原 Git SHA 一致。字元為 Unicode code point，行數為 LF split 含尾空行。非 Token；未驗 live 手機 DB。

| scope | canonical | Git Blob | UTF-8 bytes | chars | lines |
|---|---|---|---:|---:|---:|
| main ecc8236c2e9eb09a2283c4650749b287c35cd946 | Roadmap | d1214dbe8d090b7dda037200b8827a2991ab9c3a | 1011533 | 995626 | 3373 |
| main | Architecture | afa63c2861585a85681228088e1dc316350f86b7 | 989957 | 975398 | 3496 |
| main | Index | e23810facf7c91c103ff4cf49e4399a6ba4efece | 943338 | 936164 | 3142 |
| Draft #914 60bb786a37ec6216095bba409c5eaa5c0e77173f | Roadmap | 7a4e410ced93e1a30af354d0bad1cae35860e5a1 | 1032891 | 1016964 | 3434 |
| draft | Architecture | 14e5f5b684f464870cc2cbb93bf2e83588ca946f | 1011315 | 996736 | 3557 |
| draft | Index | 7420e70babd551b8b504acba23a6bb0fa37ca656 | 963796 | 956600 | 3203 |

Locator `docs/governance/CONTEXT_ARCHIVE_LOCATOR_20261203.json` Blob 1057d09502028ceacb1c8b4226cabc218c237930：6 pins、20205 行無缺口區段、2794 headings/sections、29 歷史 Gate matrix rows、20 歷史架構 crosswalk rows。保留原文 scope，不把歷史 CURRENT、closed issue、keyword matches 當現行結案。關鍵詞索引僅定位 #907/#482/#796/#880/#19/#861 與安全契約。

## B. 現行映射進度（尚未完成全 Gate）
歷史矩陣與 Roadmap Tree 分層：Draft Index L2836–2875、Roadmap L2999–3058、Architecture L2968–3233（UI/API/DDL/Crosswalk）均有 exact ref/range；Schema 原文包含 26 主表宣告、5 shared tables 及 views 等歷史敘述，**不是 live schema 欄位清冊或重新驗收**。保留 source、migration、read/write contract，不能依歷史表格推定實際現況。
Live 23 open Issue IDs: 861,796,482,479,457,295,278,164,144,58,48,47,44,43,42,40,20,19,18,16,9,7,6。#907/#880 API closed；正式 OWNER_PASS / SAFE_PARK 的 exact scope 仍以原 Owner/Source evidence 為準。其餘 Gate 包含已閉合／未驗收／撤銷等，不以 open issues 取代完整映射。

現行 G265 工作導航候選（不是權威改寫）：Issue #861 OPEN，唯一 Draft #914 head 60bb786a37ec6216095bba409c5eaa5c0e77173f；Exact CI 8/8 SUCCESS，Frontend 47107489370 Job 144257435920 原始 marker PASS_G265_MANUAL_SAVE_COMPENSATION_AUTHORITY_ISOLATION、PASS G265_WARROOM_PRODUCTION_STALE_PRE_SQL_ZERO_WRITE_AND_FRESH_RELOAD。前一個具名 War Room deadline 已 CI_PASS，不能推成 global G265 CLOSED；原 checkpoint 7378612729。剩餘 Manual Save reconciliation／persisted reload、actual Apply native admission、rollback/ACK-loss、簽章、Owner、protected merge 仍未完成。父項 G265／子任務本身開始前置與全父 Gate closure 分開；開始前置為 fresh head/STOP/unique writer/expected parent，不依父 Gate CLOSED。責任 PRIMARY_AUTOMATION 或 OWNER_DIRECT 分列；#907 禁重驗、#482/#796/#880/#19 保留原 HOLD/SAFE_PARK。
具名候選 Source：assets/js/explicit-manual-draft-save-v042737.js Blob d082d0c87ca7bd64668cebc07c65650be686c358；acceptDetail L294、saveManual L297、guardAction L307；analysis-confirmation-workbench.js Blob 528546d03c7bafd4aff954dcecd44833558483e4 applyConfirmed L183；既有 scripts/g265-analysis-revision-binding-atomic-contract.mjs。受控 actual extracted consumer probe：promotion 返回 reconciliation_required、rollback_ok=false；第一次 Apply guard 阻擋；same receipt group-selected 清 touched 後第二次 guard 未阻擋。Synthetic dependencies，非 native、非玩家資料事故。派工 P0 修補不確定狀態 guard、隔離 A/B、reconciliation 明確驗證，後續再驗 persisted reload。

## C. 讀取契約候選（不改 canonical）
L0 現行專案規範；L1 fresh main/open PR/base/head/exact CI/Issue/checkpoint/STOP；L2 指定 Source/Test 函數；L3 依 locator 的 ref,path,sha,start,end 讀詳細歷史；L4 工具端全檔、hash、CI log、DB/Artifact (禁止真實玩家資料測試)。先在工具端比對 exact Blob 與版本，僅回傳必要欄位、具名 excerpt、真實 SHA/marker。不能截掉安全欄位；現行文件 drift 先讀差異再更新 locator，不把舊 locator 當 current。Archive JSON 本身 676753 bytes，只讀指定 source/key/range，禁止整檔注入模型。
驗證實例：Draft Roadmap L1–6 直接 fetch_file line range 與完整 blob 相同 SHA、內容 trimEnd 比對一致；2150 UTF-8 bytes 原始切片（全檔 1032891）。必要時 tool 內再摘要；非實際模型 Token 節省。初始模型回傳軟預算 48 KiB、96 KiB 安全斷點；Navigation 1、canonical 各 2、Issue 3、PR 1、Source 12、Diff 8、CI PASS 1/FAIL 4、Evidence 2、Snapshot 2 KiB。無完整輸出量計數器標 UNKNOWN。所有原始資料仍可回查。

## D/E. 未完成與切換 HOLD
- 全量 live Gate / subtask ID、直接依賴 DAG、closure/NEVER_RERUN、Source/Evidence、Owner、撤銷/已消耗 attempt 語義映射未完整驗收；歷史矩陣不能代替。
- 全 active Source、Host、CI、既有 verifier 對 canonical 路徑/欄位/內容/sha 的依賴尚未完整盤點；不能聲稱相容。
- Schema/API 結構僅保留原文 anchor；未完成候選結構對照驗收。
- 不覆寫三份 canonical、不建立競爭 PR、不合併、不切換；先完成語義映射與讀取器相容，核 fresh main/product PR，依既有安全流程合法切換。若 product HEAD 更新，先重核差異，不阻斷產品施工。
- GOV-03 永久精簡設定尚未啟用；方案 C 可在既有規範下運作具名派工，仍遵守原完整安全規則。
