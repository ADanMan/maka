<!--
  Licensed to the Apache Software Foundation (ASF) under one
  or more contributor license agreements.  See the NOTICE file
  distributed with this work for additional information
  regarding copyright ownership.  The ASF licenses this file
  to you under the Apache License, Version 2.0 (the
  "License"); you may not use this file except in compliance
  with the License.  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing,
  software distributed under the License is distributed on an
  "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
  KIND, either express or implied.  See the License for the
  specific language governing permissions and limitations
  under the License.
-->

# Stage Ask regression checks

This fixture supports [Apache Maka issue #8144](https://github.com/apache/maka/issues/8144). The workbook has two synthetic sheets. On 核对样例, E8 shows −700 although C8 minus D8 is 700.

Use Node.js 24 or later. From this directory, pass the path to a Maka source checkout. The script prints the checked revision and any local changes.

```sh
node check.mjs /path/to/maka
```

`workbook-preview.json` contains the captured output of Maka's workbook reader at `e8ea392`. The script uses it to check 432 selections with different column orders, selection directions, and page boundaries. It also checks the CSV boundary in #8315 and runs the five relevant JavaScript test files. It reports whether the known CSV failure is still present. A green unit test count alone does not prove that case is fixed.

Add `--headless` to run the workbook, CSV/TSV, DOCX, PDF and Stage session tests. Make the normal development dependencies and the Cargo offline cache available in that checkout.

```sh
node check.mjs /path/to/maka --headless
```

For a manual workbook check, open [the sample workbook](01-%E9%94%80%E5%94%AE.xlsx) on 核对样例, move E between C and D, and select those three columns across rows 6–8. Ask should show `C,E,D · 6–8` and quote `["9600","-700","8900"]` on row 8. The rapid check covers the source mapping using the reordered column indices. The header drag itself needs a viewer run.

The rapid check passed on `e8ea392` with 67 JavaScript tests. With the changes from #8355, #8361 and #8362 applied to the same base, it passed with 69 tests. In a separate trial of the two files from #8320 at `036de49`, it passed with 73 tests and the CSV score stayed in column C. The five headless suites passed 66 tests on the base. These are local results.
