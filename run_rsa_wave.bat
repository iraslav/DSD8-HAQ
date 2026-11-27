@echo off
REM run_rsa_wave.bat -- the RSA enclave at clock level, driven by the processor.
REM   run_rsa_wave.bat encrypt   SECURE mode: N=33 E=3 D=7, encrypt 5 -> 26, decrypt 26 -> 5
REM   run_rsa_wave.bat debug     DEBUG mode: breakpoint, register read, 3 single steps, resume
REM Writes build\rsa_wave_<mode>.vcd (waveform) and build\rsa_wave_<mode>.txt (clock-by-clock log)
REM and opens the waveform in GTKWave with tb\rsa_wave_<mode>.gtkw.
cd /d "%~dp0"
if not exist build mkdir build
set MODE=%1
if "%MODE%"=="" set MODE=encrypt
set DEF=
if /i "%MODE%"=="debug" set DEF=-DDEBUG_DEMO
if /i not "%MODE%"=="debug" set MODE=encrypt
set PY=python
where python >nul 2>nul || set PY=py -3
%PY% tools\dsd8asm.py tests\wave\W1_rsa_encrypt.asm -o tb\data\w1_rsa_encrypt.hex
%PY% tools\dsd8asm.py tests\wave\W2_rsa_debug.asm -o tb\data\w2_rsa_debug.hex
set RTL=rtl\alu.v rtl\btn_debounce.v rtl\control_unit.v rtl\cpu_mailbox.v rtl\data_memory.v rtl\dsd8_cpu.v rtl\dsd8_secure_top.v rtl\flags_reg.v rtl\instr_decoder.v rtl\instr_memory.v rtl\io_bus.v rtl\prog_counter.v rtl\register_file.v rtl\rsa_enclave.v rtl\rsa_modexp.v rtl\seg7_driver.v
iverilog -g2005 -s rsa_wave %DEF% -o build\rsa_wave_%MODE%.vvp %RTL% tb\rsa_wave.v
if errorlevel 1 goto :eof
vvp build\rsa_wave_%MODE%.vvp
echo.
start "" notepad build\rsa_wave_%MODE%.txt
start "" gtkwave build\rsa_wave_%MODE%.vcd tb\rsa_wave_%MODE%.gtkw
