@echo off
REM run_enclave_demo.bat -- RSA security-enclave extension: tests and demo in Icarus.
REM Double-click it, or run it from a Command Prompt opened in this folder.
cd /d "%~dp0"
echo Running in: %CD%
set PY=python
where python >nul 2>nul || set PY=py -3
if not exist build mkdir build

echo.
echo ===== 1. Assemble the enclave programs (secure + debug sessions) =====
%PY% tools\dsd8asm.py tests\secure\enclave_server.asm -o tb\data\enclave_server.hex
%PY% tools\dsd8asm.py tests\secure\enclave_client.asm -o tb\data\enclave_client.hex
%PY% tools\dsd8asm.py tests\secure\S01_enclave_selftest.asm -o tb\data\S01_enclave_selftest.hex

set RTL=rtl\alu.v rtl\btn_debounce.v rtl\control_unit.v rtl\cpu_mailbox.v rtl\data_memory.v rtl\dsd8_cpu.v rtl\dsd8_secure_top.v rtl\flags_reg.v rtl\instr_decoder.v rtl\instr_memory.v rtl\io_bus.v rtl\prog_counter.v rtl\register_file.v rtl\rsa_enclave.v rtl\rsa_modexp.v rtl\seg7_driver.v

echo.
echo ===== 2. RSA engine: 400 vectors against Python pow() =====
iverilog -g2005 -s tb_rsa_modexp -o build\rsa1.vvp %RTL% tb\tb_rsa_modexp.v && vvp build\rsa1.vvp

echo.
echo ===== 3. Enclave peripheral: own key, peer key, write-only private key, lock, stall =====
iverilog -g2005 -s tb_rsa_enclave -o build\rsa2.vvp %RTL% tb\tb_rsa_enclave.v && vvp build\rsa2.vvp

echo.
echo ===== 4. Mailbox between the two processors =====
iverilog -g2005 -s tb_cpu_mailbox -o build\rsa3.vvp %RTL% tb\tb_cpu_mailbox.v && vvp build\rsa3.vvp

echo.
echo ===== 5. One processor programs and uses the enclave (9 checks) =====
iverilog -g2005 -s tb_rsa_cpu -o build\rsa4.vvp %RTL% tb\tb_rsa_cpu.v && vvp build\rsa4.vvp

echo.
echo ===== 6. DEMO in SECURE mode: channel closed for wrong keys, encrypted data both ways when keys match =====
iverilog -g2005 -s tb_dsd8_secure_top -o build\rsa5.vvp %RTL% tb\tb_dsd8_secure_top.v && vvp build\rsa5.vvp

echo.
echo ===== 7. DEBUGGER: every debug feature of the enclave, bus level =====
iverilog -g2005 -s tb_rsa_debug -o build\rsa6.vvp %RTL% tb\tb_rsa_debug.v && vvp build\rsa6.vvp

echo.
echo ===== 8. DEMO in DEBUG mode: mode selector = debug, both processors debug their enclave =====
iverilog -g2005 -s tb_dsd8_secure_debug -o build\rsa7.vvp %RTL% tb\tb_dsd8_secure_debug.v && vvp build\rsa7.vvp

echo.
echo Done. Every section should end with TESTBENCH: PASS
echo ("Not enough words" warnings are normal: programs are shorter than 512 words.)
pause
