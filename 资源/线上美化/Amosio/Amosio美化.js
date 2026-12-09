/*
Amosio美化 v1.0 -- Author: 山羊

════════════════════════════════════════════════════════════════════════════════
I. THIRD-PARTY ICON ATTRIBUTION
════════════════════════════════════════════════════════════════════════════════
Source chain: Yesicon (https://yesicon.app) -> Iconify -> @iconify/json 2.2.541

[1] ic:baseline-history  Google Material Icons
  Yesicon page: https://yesicon.app/zh-Hans/ic/baseline-history
  Official info.json, verbatim (@iconify-json/ic/info.json):
  {
  	"prefix": "ic",
  	"name": "Google Material Icons",
  	"total": 10955,
  	"version": "1.0.32",
  	"author": {
  		"name": "Material Design Authors",
  		"url": "https://github.com/material-icons/material-icons"
  	},
  	"license": {
  		"title": "Apache 2.0",
  		"spdx": "Apache-2.0",
  		"url": "https://github.com/material-icons/material-icons/blob/master/LICENSE"
  	},
  	"samples": [
  		"baseline-notifications-active",
  		"outline-person-outline",
  		"twotone-videocam-off",
  		"sharp-flash-on",
  		"baseline-volume-mute",
  		"twotone-battery-20"
  	],
  	"height": 24,
  	"category": "Material",
  	"palette": false
  }
  SPDX: Apache-2.0    LICENSE: https://github.com/material-icons/material-icons/blob/master/LICENSE

[2] material-symbols:bookmarks-outline  Material Symbols
  Yesicon page: https://yesicon.app/zh-Hans/material-symbols/bookmarks-outline
  Official info.json, verbatim (@iconify-json/material-symbols/info.json):
  {
  	"prefix": "material-symbols",
  	"name": "Material Symbols",
  	"total": 15816,
  	"author": {
  		"name": "Google",
  		"url": "https://github.com/google/material-design-icons"
  	},
  	"license": {
  		"title": "Apache 2.0",
  		"spdx": "Apache-2.0",
  		"url": "https://github.com/google/material-design-icons/blob/master/LICENSE"
  	},
  	"samples": [
  		"downloading",
  		"privacy-tip",
  		"filter-drama-outline",
  		"assignment-ind",
  		"monitoring",
  		"desktop-access-disabled-outline-sharp"
  	],
  	"height": 24,
  	"category": "Material",
  	"tags": [
  		"Has Padding"
  	],
  	"palette": false
  }
  SPDX: Apache-2.0    LICENSE: https://github.com/google/material-design-icons/blob/master/LICENSE

[3] mdi:phone-outgoing  Material Design Icons
  Yesicon page: https://yesicon.app/zh-Hans/mdi/phone-outgoing
  Official info.json, verbatim (@iconify-json/mdi/info.json):
  {
  	"prefix": "mdi",
  	"name": "Material Design Icons",
  	"total": 7447,
  	"author": {
  		"name": "Pictogrammers",
  		"url": "https://github.com/Templarian/MaterialDesign"
  	},
  	"license": {
  		"title": "Apache 2.0",
  		"spdx": "Apache-2.0",
  		"url": "https://github.com/Templarian/MaterialDesign/blob/master/LICENSE"
  	},
  	"samples": [
  		"account-check",
  		"bell-alert-outline",
  		"calendar-edit",
  		"skip-previous",
  		"home-variant",
  		"lock-open-outline"
  	],
  	"height": 24,
  	"category": "Material",
  	"tags": [
  		"Precise Shapes",
  		"Has Padding"
  	],
  	"palette": false
  }
  SPDX: Apache-2.0    LICENSE: https://github.com/Templarian/MaterialDesign/blob/master/LICENSE

════════════════════════════════════════════════════════════════════════════════
II. APACHE LICENSE 2.0 SECTION 4 CONDITIONS
════════════════════════════════════════════════════════════════════════════════
Section 4(a) -- Provide a copy of the License to recipients:
  Each of the two distributed files embeds one complete English original of
  Apache License 2.0 (Section IV). Per the ASF apply-license guidance:
  "You only need to add one full copy of the license per distribution."
  -- https://www.apache.org/dev/apply-license.html

Section 4(b) -- MODIFICATIONS NOTICE (prominent notice of changed files):
  The SVGs of the three icons listed in Section II have been modified. Notice is
  hereby given prominently:
  - Converted from standalone .svg files into CSS data:image/svg+xml URIs,
    URL-encoded;
  - Rendered through CSS mask-image / background instead of inline <svg>;
  - fill was set to black / #000; the visible color now comes from currentColor
    and CSS variables such as var(--inp-icon);
  - The original width / height attributes were removed; display size is now
    controlled by variables such as --yb-ts-icon and --inp-icon-size;
  - The path d values were re-expressed in equivalent notation (absolute vs
    relative, commas vs spaces). Geometry is unchanged: no path segment was
    added or removed and the icon semantics are unchanged;
  - None of the icons is used in a Brand / Logos category.
  This notice does not change the license status of the upstream icons; each
  remains subject to Apache License 2.0.

Section 4(c) -- Retain copyright, patent, trademark and attribution notices:
  The upstream SVG files of the three icons contain no embedded copyright
  headers. All official attribution is retained verbatim in Sections I and III
  (official README / LICENSE / info.json, unmodified). The Material Symbols
  metadata states: AUTHOR: Google LLC / Copyright Google LLC. Google Material
  Icons: Material Design Authors. Material Design Icons: Pictogrammers.

Section 4(d) -- NOTICE file:
  The repository roots of google/material-design-icons,
  material-icons/material-icons and Templarian/MaterialDesign were checked and
  contain no NOTICE text file, so this condition is not triggered. Per ASF
  guidance, where the upstream ships no NOTICE there is nothing to propagate;
  the License copy must still be included.
  -- https://issues.apache.org/jira/browse/LEGAL-357

════════════════════════════════════════════════════════════════════════════════
III. VERBATIM OFFICIAL TEXTS
════════════════════════════════════════════════════════════════════════════════
[3.1] Iconify official License paragraph (https://iconify.design/getting-started/):
"Iconify is an open source project. Almost all parts of the project use MIT license. Some older packages use Apache 2.0 and/or GPL 2.0 licenses. This license does not apply to icons. Icon sets use various open source licenses, see each icon set for details."

[3.2] Verbatim icon-set listing text from Yesicon (site UI, Chinese; https://yesicon.app):
"Material Symbols 100 15118 个图标 作者:Google 开源协议:Apache 2.0"
"Google Material Icons 102 10955 个图标 作者:Material Design Authors 开源协议:Apache 2.0"
"Material Design Icons 103 7447 个图标 作者:Pictogrammers 开源协议:Apache 2.0"

[3.3] Google official repository README, "License" section, verbatim:
  https://github.com/google/material-design-icons
## License

We have made these icons available for you to incorporate into your products under the [Apache License Version 2.0](https://www.apache.org/licenses/LICENSE-2.0.txt). Feel free to remix and re-share these icons and documentation in your products.
We'd love attribution in your app's *about* screen, but it's not required.

[3.4] Google Developers, verbatim:
  "许可 我们为您提供了这些图标，以便您将它们整合到 Apache License 2.0 许可的产品。
  我们希望您在应用的简介屏幕中注明出处，但这并非强制性要求。"
  https://developers.google.cn/fonts/docs/material_symbols

[3.5] Pictogrammers official license page, current text, verbatim:
  https://pictogrammers.com/docs/general/license/
Pictogrammers Free License
Last Updated: February 1st, 2023
This package is released as free, open-source, and GPL friendly by the
[Pictogrammers](https://pictogrammers.com/). You may use it for commercial
projects, open-source projects, or anything really.
# Icons: Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
Some of the icons are redistributed under the Apache 2.0 license. All other
icons are either redistributed under their respective licenses or are
distributed under the Apache 2.0 license.
# Fonts: Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
All web and desktop fonts are distributed under the Apache 2.0 license. Web
and desktop fonts contain some icons that are redistributed under the Apache
2.0 license. All other icons are either redistributed under their respective
licenses or are distributed under the Apache 2.0 license.
# Code: MIT (https://opensource.org/licenses/MIT)
The MIT license applies to all non-font and non-icon files.
Footnote: Icons in the "Brand / Logos" category are not covered by this license.
Brand and Logo icons are deprecated and being removed for legal reasons.

[3.6] Templarian/MaterialDesign repository LICENSE, verbatim:
Pictogrammers Free License
--------------------------

This icon collection is released as free, open source, and GPL friendly by
the [Pictogrammers](http://pictogrammers.com/) icon group. You may use it
for commercial projects, open source projects, or anything really.

# Icons: Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
Some of the icons are redistributed under the Apache 2.0 license. All other
icons are either redistributed under their respective licenses or are
distributed under the Apache 2.0 license.

# Fonts: Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
All web and desktop fonts are distributed under the Apache 2.0 license. Web
and desktop fonts contain some icons that are redistributed under the Apache
2.0 license. All other icons are either redistributed under their respective
licenses or are distributed under the Apache 2.0 license.

# Code: MIT (https://opensource.org/licenses/MIT)
The MIT license applies to all non-font and non-icon files.

════════════════════════════════════════════════════════════════════════════════
IV. APACHE LICENSE 2.0 -- COMPLETE ENGLISH ORIGINAL, VERBATIM
════════════════════════════════════════════════════════════════════════════════

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

════════════════════════ END OF THIRD-PARTY ICON NOTICES ════════════════════════
*/

function setupBubbleBoard(ctx, passesGate) {
  const TS_MARK = "data-yb-ts-v1";
  const TS_ORIG = "data-yb-ts-orig";
  const TS_KIND = "data-yb-ts-kind";
  const H_MARK = "data-yb-trans-h";
  const S_MARK = "data-yb-trans-scope";
  const HVAR = "--trans-h";
  

  const HDR_CLS = "yb-hdr-panel";
  const HDR_MARK = "data-yb-hdr-v1";
  const ECG_D = "M0 32 L16 32 L21 28 L26 32 L34 32 L38 36 L42 12 L46 46 L50 30 L58 32 L66 26 L74 32 L100 32";
  const HEART_D = "M50 3 C48.5 .5 44 .5 44 4 C44 7 47 9.5 50 12 C53 9.5 56 7 56 4 C56 .5 51.5 .5 50 3 Z";

  function hdrVal(w, key, dflt) {
    let v = "";
    try { v = getComputedStyle(w).getPropertyValue(key); } catch (e) {}
    v = String(v || "").trim().replace(/^["']|["']$/g, "");
    return v || dflt;
  }
  

  function hdrName(w) {
    const t = w.querySelector("header.page-header .page-title");
    if (!t) return "";
    let raw = "";
    for (let i = 0; i < t.childNodes.length; i++) {
      if (t.childNodes[i].nodeType === 3) { raw = t.childNodes[i].textContent; break; }
    }
    return String(raw).replace(/^线下\s*·\s*/, "").trim();
  }
  

  function hdrSrc(w, side) {
    const sel = side === "me" ? 'img[alt="Me"][src]' : '.chat-msg-avatar img[alt=""][src]';
    const im = w.querySelector(sel);
    return im ? (im.getAttribute("src") || "") : "";
  }
  const hdrAvatarCache = new Map();
  function hdrCachedSrc(w, side) {
    let e = hdrAvatarCache.get(w);
    if (!e) { e = { other: "", me: "" }; hdrAvatarCache.set(w, e); }
    const fresh = hdrSrc(w, side);
    if (fresh) { e[side] = fresh; return fresh; }
    return e[side];
  }
  function hdrPanelHTML() {
    return '<div class="yb-hdr-top">'
      + '<div class="yb-hdr-lines"><div class="yb-hdr-name"></div><div class="yb-hdr-bio"></div></div>'
      + '<div class="yb-hdr-pair">'
      + '<img class="yb-hdr-av" data-side="other" alt="">'
      + '<svg class="yb-hdr-ecg" viewBox="0 0 100 50" aria-hidden="true">'
      + '<path class="yb-hdr-heart" d="' + HEART_D + '"/>'
      + '<path class="yb-hdr-ecg-base" pathLength="132" d="' + ECG_D + '"/>'
      + '<path class="yb-hdr-ecg-live" pathLength="132" d="' + ECG_D + '"/>'
      + '</svg>'
      + '<img class="yb-hdr-av" data-side="me" alt="">'
      + '</div></div>'
      + '<div class="yb-hdr-btns">'
      + '<button class="yb-hdr-btn" type="button" data-yb-hdr-act="back"></button>'
      + '<button class="yb-hdr-btn" type="button" data-yb-hdr-act="more"></button>'
      + '</div>'
      + '<div class="yb-hdr-divider"><span>iMessage</span></div>';
  }
  
  function hdrText(el, v) { if (el && el.textContent !== v) el.textContent = v; }
  function hdrImg(img, src) {
    if (!img) return;
    const cur = img.getAttribute("src") || "";
    if (src) { if (cur !== src) img.setAttribute("src", src); }
    else if (cur) img.removeAttribute("src");
  }
  function hdrBuild(w) {
    const p = document.createElement("div");
    p.className = HDR_CLS;
    p.setAttribute(HDR_MARK, "");
    p.setAttribute("data-yb-typing", "0");
    p.innerHTML = hdrPanelHTML();
    
    p.querySelectorAll(".yb-hdr-btn").forEach(b => {
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        const label = b.getAttribute("data-yb-hdr-act") === "back" ? "返回" : "更多";
        const native = w.querySelector('header.page-header button.page-back-btn[aria-label="' + label + '"]');
        if (native) native.click();
      });
    });
    const h = w.querySelector("header.page-header");
    if (h && h.parentNode === w) w.insertBefore(p, h.nextSibling);
    else w.insertBefore(p, w.firstChild);
    return p;
  }
  function syncHeaders(rs) {
    hdrAvatarCache.forEach((_v, rw) => { if (!rw.isConnected) hdrAvatarCache.delete(rw); });
    
    document.querySelectorAll("." + HDR_CLS).forEach(p => {
      const w = p.closest(".chat-room-wrapper");
      if (!w || !w.isConnected || !passesGate(w) || !rs.some(pair => pair[0] === w)) p.remove();
    });
    rs.forEach(pair => {
      const w = pair[0];
      let p = w.querySelector(":scope > ." + HDR_CLS);
      if (!p || !p.isConnected) p = hdrBuild(w);   
      hdrText(p.querySelector(".yb-hdr-name"), hdrName(w));
      hdrText(p.querySelector(".yb-hdr-bio"), hdrVal(w, "--yb-hdr-bio-text", ""));
      hdrText(p.querySelector('[data-yb-hdr-act="back"]'), hdrVal(w, "--yb-hdr-btn1", "reverie"));
      hdrText(p.querySelector('[data-yb-hdr-act="more"]'), hdrVal(w, "--yb-hdr-btn2", "susurrus"));
      hdrImg(p.querySelector('img[data-side="other"]'), hdrCachedSrc(w, "other"));
      hdrImg(p.querySelector('img[data-side="me"]'), hdrCachedSrc(w, "me"));
      
      const flag = w.querySelector("header.page-header .chat-typing-indicator") ? "1" : "0";
      if (p.getAttribute("data-yb-typing") !== flag) p.setAttribute("data-yb-typing", flag);
    });
  }
  function clearHeaders() {
    document.querySelectorAll("." + HDR_CLS).forEach(p => p.remove());
    hdrAvatarCache.clear();
  }

  const WEEK_EN = { "日": "Sunday", "一": "Monday", "二": "Tuesday", "三": "Wednesday",
                    "四": "Thursday", "五": "Friday", "六": "Saturday" };
  const MON_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n) => String(n).padStart(2, "0");
  
  const to12 = (h, mi) => (h % 12 || 12) + "/" + pad(mi) + " " + (h >= 12 ? "pm" : "am");

  

  function enTime(raw) {
    const s = String(raw == null ? "" : raw).trim();
    let m;
    if ((m = s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日\s+(\d{1,2}):(\d{2})$/))) {
      return { text: MON_EN[+m[2] - 1] + " " + (+m[3]) + ", " + m[1] + " " + to12(+m[4], +m[5]), kind: "cross-year" };
    }
    if ((m = s.match(/^(\d{1,2})月(\d{1,2})日\s+(\d{1,2}):(\d{2})$/))) {
      return { text: MON_EN[+m[1] - 1] + " " + (+m[2]) + " " + to12(+m[3], +m[4]), kind: "same-year" };
    }
    if ((m = s.match(/^星期([日一二三四五六])\s+(\d{1,2}):(\d{2})$/))) {
      return { text: WEEK_EN[m[1]] + " " + to12(+m[2], +m[3]), kind: "weekday" };
    }
    if ((m = s.match(/^昨天\s+(\d{1,2}):(\d{2})$/))) {
      return { text: "Yesterday " + to12(+m[1], +m[2]), kind: "yesterday" };
    }
    if ((m = s.match(/^(\d{1,2}):(\d{2})$/))) {
      return { text: "Today " + to12(+m[1], +m[2]), kind: "today" };
    }
    return null;
  }

  

  function isRealTimeStamp(sp) {
    if (!sp || sp.nodeType !== 1 || !sp.classList || !sp.classList.contains("chat-sys-msg")) return false;
    if (sp.classList.contains("chat-load-more-button")) return false;
    if (!sp.classList.contains("select-none")) return false;
    const p = sp.parentElement;
    if (!p || !/\bjustify-center\b/.test(String(p.className || ""))) return false;
    if (!sp.closest(".chat-scroll-anchored")) return false;
    return true;
  }

  function restoreTime() {
    document.querySelectorAll("[" + TS_MARK + "]").forEach(sp => {
      const orig = sp.getAttribute(TS_ORIG);
      if (orig != null && sp.textContent !== orig) sp.textContent = orig;
      sp.removeAttribute(TS_ORIG);
      sp.removeAttribute(TS_MARK);
      sp.removeAttribute(TS_KIND);
    });
  }

  function syncTime(w) {
    const list = w.querySelectorAll("span.chat-sys-msg");
    for (let i = 0; i < list.length; i++) {
      const sp = list[i];
      if (!isRealTimeStamp(sp)) continue;
      
      const stored = sp.getAttribute(TS_ORIG);
      const orig = stored != null ? stored : String(sp.textContent || "");
      const en = enTime(orig);
      if (!en) continue;                       
      if (stored == null) sp.setAttribute(TS_ORIG, orig);
      if (sp.textContent !== en.text) sp.textContent = en.text;
      if (sp.getAttribute(TS_MARK) !== en.text) sp.setAttribute(TS_MARK, en.text);
      if (sp.getAttribute(TS_KIND) !== en.kind) sp.setAttribute(TS_KIND, en.kind);
    }
  }

  

  function readNum(w, key, dflt) {
    let v = NaN;
    try { v = parseFloat(getComputedStyle(w).getPropertyValue(key)); } catch (e) {}
    return isFinite(v) && v >= 0 ? v : dflt;
  }
  function isActive(w) {
    const layer = w.closest ? w.closest(".chat-room-layer") : null;
    if (layer && (layer.style.display === "none" || getComputedStyle(layer).display === "none")) return false;
    return true;
  }
  function rooms() {
    const out = [], seen = new Set();
    document.querySelectorAll(".chat-room-wrapper").forEach(w => {
      if (seen.has(w) || !w.isConnected || !isActive(w)) return;
      if (!passesGate(w)) return;
      const anc = w.querySelector(".chat-scroll-anchored") || w.querySelector(".page-body.chat-room-main-pane");
      if (anc) { seen.add(w); out.push([w, anc]); }
    });
    return out;
  }
  function clearTrans() {
    document.querySelectorAll("[" + H_MARK + "]").forEach(el => {
      el.style.removeProperty(HVAR);
      el.style.removeProperty("padding-bottom");
      el.removeAttribute(H_MARK);
    });
    document.querySelectorAll("[" + S_MARK + "]").forEach(el => el.removeAttribute(S_MARK));
  }

  function measureTrans(w, anchor) {
    const below = readNum(w, "--yb-trans-below", 6);
    const layoutFallback = readNum(w, "--yb-trans-layout", 23);
    const maxH = Math.max(readNum(w, "--yb-trans-h-max", 600), 20000);
    const shells = Array.prototype.slice.call(anchor.children)
      .filter(el => el && el.nodeType === 1 && getComputedStyle(el).display !== "none");

    const perTarget = new Map();
    shells.forEach(shell => {
      const trs = shell.querySelectorAll(
        ".chat-bubble-role-user .chat-bilingual-section-translation, " +
        ".chat-bubble-role-assistant .chat-bilingual-section-translation");
      for (let i = 0; i < trs.length; i++) {
        const tr = trs[i];
        
        if (tr.closest(".voice-msg-text-bubble")) continue;
        if (tr.closest(".chat-thought-body, .chat-reasoning-translation, .chat-sys-msg")) continue;
        const bub = tr.closest(".chat-bubble-role-user, .chat-bubble-role-assistant");
        if (!bub) continue;
        let target = shell;
        const group = tr.closest(".chat-vc-group-border");
        if (group) {
          for (let j = 0; j < group.children.length; j++) {
            if (group.children[j].contains(tr)) { target = group.children[j]; break; }
          }
        }
        const r = tr.getBoundingClientRect(), bb = bub.getBoundingClientRect();
        if (!r.height && !r.width) continue;

        

        let baseNextTop = null;
        let baseTsTop = null;
        let curPad = 0;
        try { curPad = parseFloat(getComputedStyle(target).paddingBottom) || 0; } catch (e) {}
        let nx = target.nextElementSibling;
        while (nx) {
          if (baseTsTop === null) {
            const tsp = nx.matches && nx.matches("span.chat-sys-msg")
              ? nx : nx.querySelector("span.chat-sys-msg");
            if (tsp && isRealTimeStamp(tsp)) {
              baseTsTop = tsp.getBoundingClientRect().top - curPad;
            }
          }
          const nb = nx.querySelector(".chat-bubble-role-user, .chat-bubble-role-assistant");
          if (nb) {
            baseNextTop = nb.getBoundingClientRect().top - curPad;
            const qp = nx.querySelector(".chat-quote-preview");
            if (qp) {
              const qTop = qp.getBoundingClientRect().top - curPad;
              if (isFinite(qTop) && qTop < baseNextTop) baseNextTop = qTop;
            }
            break;
          }
          nx = nx.nextElementSibling;
        }
        const X = r.bottom - bb.bottom;
        let H;
        if (baseNextTop !== null && isFinite(baseNextTop)) {
          H = Math.ceil(r.bottom - baseNextTop + below);
        } else {
          H = Math.ceil(X - layoutFallback + below);
        }
        if (baseTsTop !== null && isFinite(baseTsTop)) {
          H = Math.max(H, Math.ceil(r.bottom - baseTsTop + below));
        }
        H = Math.max(0, Math.min(maxH, H));
        const prev = perTarget.get(target);
        if (prev === undefined || H > prev) perTarget.set(target, H);
      }
    });

    const plans = [];
    perTarget.forEach((H, target) => plans.push([target, H + "px"]));
    const planned = new Set(plans.map(p => p[0]));
    

    document.querySelectorAll("[" + H_MARK + "]").forEach(el => {
      if (planned.has(el) || el.closest(".chat-room-wrapper") !== w) return;
      el.style.removeProperty(HVAR);
      el.style.removeProperty("padding-bottom");
      el.removeAttribute(H_MARK);
      el.removeAttribute(S_MARK);
    });
    plans.forEach(pair => {
      const shell = pair[0], val = pair[1];
      if (!shell.hasAttribute(S_MARK)) shell.setAttribute(S_MARK, "");
      const cur = shell.style.getPropertyValue(HVAR);
      const valN = parseFloat(val), curN = parseFloat(cur);
      if (cur === val) return;
      if (isFinite(curN) && Math.abs(curN - valN) < 1) return;
      shell.style.setProperty(HVAR, val);
      shell.style.setProperty("padding-bottom", valN + "px", "important");
      if (shell.getAttribute(H_MARK) !== val) shell.setAttribute(H_MARK, val);
    });
  }

  function transScan() {
    const rs = rooms();
    if (!rs.length) { clearTrans(); return; }
    rs.forEach(pair => measureTrans(pair[0], pair[1]));
  }

  
  let disposed = false, raf = 0, timer = 0, last = 0;
  const unsubs = [];
  function scan() {
    if (disposed) return;
    const rs = rooms();
    rs.forEach(pair => syncTime(pair[0]));
    transScan();
    syncHeaders(rs);          
  }
  function schedule() {
    if (disposed || raf || timer) return;
    const wait = Math.max(0, 64 - (Date.now() - last));
    const fire = () => { raf = 0; last = Date.now(); scan(); };
    if (wait === 0) raf = requestAnimationFrame(fire);
    else timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(fire); }, wait);
  }
  function isOwn(r) {
    const t = r.target && (r.target.nodeType === 1 ? r.target : r.target.parentElement);
    return !!(t && t.closest && t.closest(
      "[" + TS_MARK + "], [" + H_MARK + "], [" + S_MARK + "], " +
      ".yb-input-avatar, .yb-input-capsule, .yb-input-placeholder, .yb-hdr-panel, [" + HDR_MARK + "]"));
  }
  let mo = null;
  try {
    mo = new MutationObserver(recs => {
      if (recs.length && recs.every(isOwn)) return;   
      schedule();
    });
    mo.observe(document.body, {
      childList: true, subtree: true, attributes: true, characterData: true,
      attributeFilter: ["class", "style", "data-consecutive", "src", TS_MARK, H_MARK, S_MARK],
    });
  } catch (e) {}
  try { unsubs.push(ctx.hooks.on("app.ready", schedule)); } catch (e) {}
  try { unsubs.push(ctx.hooks.on("session.opened", schedule)); } catch (e) {}
  try { unsubs.push(ctx.hooks.on("plugins.changed", schedule)); } catch (e) {}
  try { unsubs.push(ctx.system.timers.setInterval(schedule, 400)); } catch (e) {}
  schedule();

  return () => {
    disposed = true;
    if (mo) mo.disconnect();
    if (raf) cancelAnimationFrame(raf);
    if (timer) clearTimeout(timer);
    unsubs.forEach(u => { try { if (typeof u === "function") u(); } catch (e) {} });
    restoreTime();
    clearTrans();
    clearHeaders();           
  };
}

export default {
  manifest: {
    id: "amosio-meihua",
    name: "Amosio美化",
    title: "Amosio美化",
    author: "山羊",
    apiVersion: 1,
    version: "1.0",
    description: "美化插件",
    permissions: ["chat.read", "ui"],
  },

  setup(ctx) {
    
    const HS = {
      v1: "--yb-inp-hs-K7wR2tNq-p1",
      v2: "--yb-inp-hs-K7wR2tNq-p2",
      v3: "--yb-inp-hs-K7wR2tNq-p3",
      vc: "--yb-inp-ck-8mDx5bZv",
      token: "w0kRBWrWaJl2dFD3UMu4jWaQIVzJlfR7lrFaE2ew5VhWGVixzSeHTUNmtmCDsaMJxkMvX",
      check: "8a78461eb0a6ec63",
      salt: "|yb-inp-v3",
    };
    const MARK = "data-yb-input-v3-K7wR2tNq";
    const PH_MARK = "data-yb-placeholder-v3";

    const fnvHex = (t) => {
      let h = 0x811c9dc5;
      for (let i = 0; i < t.length; i++) {
        h = (h ^ (t.charCodeAt(i) & 0xff)) >>> 0;
        h = Math.imul(h, 0x01000193) >>> 0;
      }
      return ("00000000" + h.toString(16)).slice(-8);
    };
    const expectedCheck = () => fnvHex(HS.token) + fnvHex(HS.token + HS.salt);

    const passesGate = (root) => {
      let cs;
      try { cs = getComputedStyle(root); } catch (e) { return false; }
      if (!cs) return false;
      const tok = cs.getPropertyValue(HS.v1).trim()
                + cs.getPropertyValue(HS.v2).trim()
                + cs.getPropertyValue(HS.v3).trim();
      const ck = cs.getPropertyValue(HS.vc).trim();
      if (!tok || !ck) return false;
      if (tok !== HS.token) return false;
      if (ck !== HS.check) return false;
      return expectedCheck() === ck;
    };

    const FALLBACK_AVATAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/></svg>';

    const states = new Map();   
    

    const avatarCache = new Map();
    const disposables = [];
    const caps = [];
    let syncing = false;
    

    let disposed = false;
    let moRaf = 0;

    

    const setAttr = (el, k, v) => {
      if (el.getAttribute(k) !== v) el.setAttribute(k, v);
    };
    const setText = (el, t) => {
      if (el.textContent !== t) el.textContent = t;
    };
    const setStyle = (el, k, v) => {
      if (el.style[k] !== v) el.style[k] = v;
    };

    

    const USER_AV_SEL = '.chat-msg-wrapper[data-role="user"] .chat-msg-avatar img[alt="Me"][src]';
    const USER_AV_SEL_LOOSE = '.chat-msg-avatar img[alt="Me"][src]';
    const pickUserAvatar = (root) => {
      if (!root) return "";
      const img = root.querySelector(USER_AV_SEL) || root.querySelector(USER_AV_SEL_LOOSE);
      const src = img && img.getAttribute("src");
      return src && src.trim() ? src : "";
    };

    

    const renderAvatar = (av, src) => {
      const mode = src ? "img" : "fallback";
      if (av.getAttribute("data-yb-av-mode") === mode) {
        if (src) {
          const img = av.querySelector("img");
          if (img) setAttr(img, "src", src);
        }
        return;
      }
      setAttr(av, "data-yb-av-mode", mode);
      if (src) {
        const img = document.createElement("img");
        img.src = src;
        img.alt = "";
        if (av.replaceChildren) av.replaceChildren(img);
        else { av.textContent = ""; av.appendChild(img); }
      } else {
        av.innerHTML = FALLBACK_AVATAR;
      }
    };

    

    

    const resolveAvatar = (root) => {
      const fresh = pickUserAvatar(root);
      if (fresh) { avatarCache.set(root, fresh); return fresh; }
      return avatarCache.get(root) || "";
    };

    const syncAvatar = (st) => {
      if (!st || !st.av) return;
      renderAvatar(st.av, resolveAvatar(st.root));
    };

    
    const syncCapsuleIcons = (cap, actions) => {
      if (!cap || !actions) return;
      ["offline", "emoji", "plus"].forEach((r) => {
        const it = cap.querySelector('.yb-input-capsule-item[data-yb-cap="' + r + '"]');
        if (!it) return;
        const native = actions.querySelector('button[data-yb-role="' + r + '"] svg');
        const cur = it.querySelector("svg");
        if (native) {
          if (cur && cur.isEqualNode(native)) return;
          if (cur) cur.remove();
          it.insertBefore(native.cloneNode(true), it.firstChild);
        } else if (cur) {
          cur.remove();
        }
      });
    };

    const classify = (b, idx, n) => {
      const al = (b.getAttribute("aria-label") || "") + "|" + (b.title || "");
      if (/停止/.test(al)) return "stop";
      if (/触发 AI 主动回复/.test(al)) return "reply";
      if (/线下|返回线上/.test(al) || b.classList.contains("chat-offline-toggle")) return "offline";
      if (/表情/.test(al)) return "emoji";
      if (n >= 6) return ["offline", "emoji", "sticker", "plus", "send", "reply"][idx];
      if (n === 5) return ["offline", "emoji", "sticker", "plus", "stop"][idx];
      return ["offline", "emoji", "send"][idx];
    };

    
    const readText = (el) => {
      let v = getComputedStyle(el).getPropertyValue("--inp-placeholder-text").trim();
      if (v.length >= 2 && (v[0] === '"' || v[0] === "'")) v = v.slice(1, -1);
      return v || "Typing...";
    };
    const syncPlaceholder = (st) => {
      const { bar, ta, ph } = st;
      if (!bar || !ta || !ph) return;
      
      const nativePH = ta.getAttribute("placeholder");
      const empty = !ta.value;
      setAttr(ta, "data-empty", empty ? "1" : "0");
      if (nativePH && nativePH.trim()) {
        setAttr(ph, "data-empty", "0");
        return;
      }
      const br = bar.getBoundingClientRect();
      const tr = ta.getBoundingClientRect();
      const cs = getComputedStyle(ta);
      setText(ph, readText(ta));
      setStyle(ph, "left", (tr.left - br.left) + "px");
      setStyle(ph, "top", (tr.top - br.top) + "px");
      setStyle(ph, "width", tr.width + "px");
      setStyle(ph, "height", tr.height + "px");
      setStyle(ph, "lineHeight", cs.lineHeight);
      setStyle(ph, "paddingLeft", cs.paddingLeft);
      setStyle(ph, "paddingTop", cs.paddingTop);
      setAttr(ph, "data-empty", empty ? "1" : "0");
    };

    
    const syncRoom = (root) => {
      const st = states.get(root);
      if (!st) return;
      const bar = root.querySelector(".chat-input-bar");
      if (!bar) return;

      

      const stale = st.bar !== bar
        || !st.av || !st.av.isConnected || st.av.parentNode !== bar
        || !st.cap || !st.cap.isConnected || st.cap.parentNode !== bar
        || !st.ph || !st.ph.isConnected || st.ph.parentNode !== bar;
      if (stale) {
        restoreRoom(root);          
        buildRoom(root, st.sid);    
        return;
      }

      

      syncAvatar(st);

      

      if (st.cap && st.cap.getAttribute("data-open") === "1") {
        const hasPanel = !!bar.querySelector(
          '.chat-plus-menu, .chat-plugin-input-toolbar, .chat-quote-bar, div[class~="h-[220px]"]');
        if (hasPanel) setAttr(st.cap, "data-open", "0");
      }

      const actions = bar.querySelector(".chat-input-actions");
      if (actions) {
        const btns = Array.from(actions.children).filter((x) => x.tagName === "BUTTON");
        btns.forEach((b, idx) => {
          setAttr(b, "data-yb-role", classify(b, idx, btns.length));
        });
      }
      
      if (st.cap) {
        syncCapsuleIcons(st.cap, actions);
        ["offline", "emoji", "plus"].forEach((r) => {
          const it = st.cap.querySelector('.yb-input-capsule-item[data-yb-cap="' + r + '"]');
          if (it) setStyle(it, "display",
            actions && actions.querySelector('button[data-yb-role="' + r + '"]') ? "" : "none");
        });
      }
      syncPlaceholder(st);
    };

    const restoreRoom = (root) => {
      const st = states.get(root);
      if (!st) return;
      st.undo.slice().reverse().forEach((f) => { try { f(); } catch (e) {} });
      
      const actions = root.querySelector(".chat-input-actions");
      if (actions) {
        Array.from(actions.children).filter((x) => x.tagName === "BUTTON")
          .forEach((b) => b.removeAttribute("data-yb-role"));
      }
      states.delete(root);
      root.removeAttribute(MARK);
    };

    
    const buildRoom = (root, sid) => {
      const bar = root.querySelector(".chat-input-bar");
      if (!bar) return;
      const actions = bar.querySelector(".chat-input-actions");
      const ta = bar.querySelector(".chat-input-textarea");
      if (!actions || !ta) return;

      const undo = [];
      const st = { root, bar, ta, undo, av: null, cap: null, ph: null, sid };

      
      const oldWrap = ta.getAttribute("wrap");
      setAttr(ta, "wrap", "off");
      undo.push(() => {
        if (oldWrap === null) ta.removeAttribute("wrap"); else setAttr(ta, "wrap", oldWrap);
        ta.removeAttribute("data-empty");
      });

      

      const guard = (e) => {
        const t = e.target && e.target.closest ? e.target.closest("button") : null;
        if (!t) return;
        const al = t.getAttribute("aria-label") || "";
        const ti = t.title || "";
        const isStop = /停止/.test(al) || /停止/.test(ti);
        const isSend = al === "发送" || ti === "发送" || t.getAttribute("data-yb-role") === "send";
        if (isSend && !isStop) { e.stopImmediatePropagation(); e.preventDefault(); }
      };
      bar.addEventListener("click", guard, true);
      undo.push(() => bar.removeEventListener("click", guard, true));

      
      const av = document.createElement("button");
      av.type = "button";
      av.className = "yb-input-avatar";
      av.setAttribute("aria-label", "展开更多输入功能");
      renderAvatar(av, resolveAvatar(root));
      

      const taAnchor = bar.querySelector(".chat-input-textarea");
      if (taAnchor) bar.insertBefore(av, taAnchor);
      else bar.insertBefore(av, bar.firstChild);
      st.av = av;

      
      const cap = document.createElement("div");
      cap.className = "yb-input-capsule";
      cap.setAttribute("data-open", "0");
      [
        { role: "offline", label: "线下模式" },
        { role: "emoji", label: "表情" },
        { role: "plus", label: "更多" },
      ].forEach((it) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "yb-input-capsule-item";
        btn.setAttribute("data-yb-cap", it.role);
        const labelEl = document.createElement("span");
        labelEl.textContent = it.label;
        btn.appendChild(labelEl);
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const native = actions.querySelector('button[data-yb-role="' + it.role + '"]');
          if (native) native.click();
          cap.setAttribute("data-open", "0");
        });
        cap.appendChild(btn);
      });
      bar.appendChild(cap);
      caps.push(cap);
      st.cap = cap;

      const capBtns = Array.from(actions.children).filter((x) => x.tagName === "BUTTON");
      capBtns.forEach((bb, idx) => setAttr(bb, "data-yb-role", classify(bb, idx, capBtns.length)));
      syncCapsuleIcons(cap, actions);

      const onAv = (e) => {
        e.stopPropagation();
        cap.setAttribute("data-open", cap.getAttribute("data-open") === "1" ? "0" : "1");
      };
      av.addEventListener("click", onAv);

      
      const ph = document.createElement("span");
      ph.className = "yb-input-placeholder";
      ph.setAttribute(PH_MARK, "1");
      ph.setAttribute("data-empty", "1");
      bar.appendChild(ph);
      st.ph = ph;

      
      const onInput = () => syncPlaceholder(st);
      ["input", "focus", "blur", "scroll", "compositionend"].forEach((ev) => {
        ta.addEventListener(ev, onInput, { passive: true });
        undo.push(() => ta.removeEventListener(ev, onInput));
      });
      let ro = null;
      if (typeof ResizeObserver !== "undefined") {
        ro = new ResizeObserver(() => syncPlaceholder(st));
        ro.observe(bar); ro.observe(ta);
        undo.push(() => ro.disconnect());
      }

      undo.push(() => {
        av.removeEventListener("click", onAv);
        av.remove(); cap.remove(); ph.remove();
        const k = caps.indexOf(cap); if (k >= 0) caps.splice(k, 1);
      });
      states.set(root, st);
      root.setAttribute(MARK, "1");
      syncRoom(root);
    };

    
    const ensure = () => {
      if (disposed) return;
      if (syncing) return;
      syncing = true;
      try {
        Array.from(document.querySelectorAll(".chat-room-wrapper")).forEach((root) => {
          if (!passesGate(root)) { restoreRoom(root); return; }
          const sid = (Array.from(root.classList).find((x) => /^session-/.test(x)) || "").slice(8)
                    || root.dataset.sessionId || "";
          if (!states.has(root)) buildRoom(root, sid);
          else syncRoom(root);
        });
      } finally { syncing = false; }
    };

    
    const onOutside = (e) => {
      if (e.target && e.target.closest && (e.target.closest(".yb-input-capsule") || e.target.closest(".yb-input-avatar"))) return;
      caps.forEach((c) => c.setAttribute("data-open", "0"));
    };
    const onEsc = (e) => { if (e.key === "Escape") caps.forEach((c) => c.setAttribute("data-open", "0")); };
    document.addEventListener("click", onOutside, true);
    document.addEventListener("keydown", onEsc, true);

    

    let mo = null;
    let moQueued = false;
    const queueEnsure = () => {
      if (disposed || moQueued || syncing) return;
      moQueued = true;
      const fire = () => { moQueued = false; if (disposed) return; ensure(); };
      if (typeof requestAnimationFrame !== "undefined") moRaf = requestAnimationFrame(fire);
      else moRaf = setTimeout(fire, 0);
    };
    if (typeof MutationObserver !== "undefined") {
      mo = new MutationObserver(queueEnsure);
      mo.observe(document.body, {
        childList: true, subtree: true, attributes: true, characterData: true,
        

        attributeFilter: ["aria-label", "title", "class", "data-yb-role", "placeholder", "src"],
      });
    }
    const tick = ctx.system.timers.setInterval(ensure, 400);
    
    disposables.push(setupBubbleBoard(ctx, passesGate));

    const offOpened = ctx.hooks.on("session.opened", () => ensure());
    const offReady = ctx.hooks.on("app.ready", () => ensure());
    ensure();
    disposables.push(offOpened, offReady, tick, () => {
      disposed = true; moQueued = false;
      if (moRaf) {
        try { cancelAnimationFrame(moRaf); } catch (e) {}
        try { clearTimeout(moRaf); } catch (e) {}
      }
      if (mo) mo.disconnect();
    });

    return () => {
      document.removeEventListener("click", onOutside, true);
      document.removeEventListener("keydown", onEsc, true);
      Array.from(states.keys()).forEach(restoreRoom);
      caps.length = 0;
      disposables.forEach((f) => { try { f(); } catch (e) {} });
    };
  },
};
