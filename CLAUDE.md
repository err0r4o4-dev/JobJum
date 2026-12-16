@AGENTS.md

# กติกาเฉพาะ Claude Code

บรรทัดแรกของไฟล์นี้ import `AGENTS.md` เพราะ Claude Code จะไม่อ่าน `AGENTS.md` เองถ้ามี `CLAUDE.md` อยู่แล้ว ห้ามลบบรรทัดนั้น และห้ามคัดลอกเนื้อหาจาก `AGENTS.md` มาไว้ในไฟล์นี้

- ห้ามใช้ symlink แทน `CLAUDE.md` หรือ `AGENTS.md` เพราะเครื่องที่ใช้เป็น Windows
- ใช้ PowerShell 7 เป็น shell หลัก และใช้ Bash tool เฉพาะกรณีที่ต้องใช้ POSIX syntax
- ติดตามงานใน [PLANS.md](PLANS.md) แทนการสร้างไฟล์ todo ใหม่
- ห้าม spawn subagent, workflow หรือ agent ทำงานคู่ขนาน ถ้าเจ้าของโปรเจกต์ไม่ได้อนุญาตในงานนั้น
- ห้ามติดตั้ง skill, plugin หรือ MCP server ถ้าไม่ได้รับอนุมัติ
- project skill อยู่ที่ `.claude/skills/<skill-name>/SKILL.md` และต้องมีรายชื่ออยู่ใน [AGENTS.md › Project skills](AGENTS.md#project-skills)
- บอกชื่อ skill ที่จะใช้และเหตุผลก่อนเรียกใช้ และห้ามอ้างว่าใช้ skill ที่ไม่ได้เรียกจริง
- ห้ามแก้ `.claude/settings.json` หรือ `.claude/settings.local.json` ถ้าไม่ได้รับคำสั่ง
- ห้ามแก้ไฟล์นอกโฟลเดอร์โปรเจกต์นี้
