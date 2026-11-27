@echo off
REM run_cycle_trace.bat -- cycle-by-cycle stages, timing and outputs of one program.
REM Usage:  run_cycle_trace.bat T36_multiply
REM         run_cycle_trace.bat X04_io_slow_readback
REM         run_cycle_trace.bat C:\path\to\my_program.asm
REM Output: the table on screen, plus in build\trace\:
REM         cycle_trace.txt               the same table, to open in Notepad
REM         cycle_trace_instructions.txt  start/retire cycle of every instruction
REM         cycle_trace.vcd               waveform for GTKWave or Vivado
cd /d "%~dp0"
set PY=python
where python >nul 2>nul || set PY=py -3
if "%~1"=="" (set PROG=T36_multiply) else (set PROG=%~1)

set ASM=%PROG%
if exist "tests\conformance\%PROG%.asm" set ASM=tests\conformance\%PROG%.asm
if exist "tests\extra\%PROG%.asm" set ASM=tests\extra\%PROG%.asm
if not exist "%ASM%" (echo Program not found: %PROG% & echo Give a name like T36_multiply or a path to a .asm file. & exit /b 1)

if not exist build\trace mkdir build\trace
%PY% tools\dsd8asm.py "%ASM%" -o build\trace\program.hex || exit /b 1
iverilog -g2005 -s tb_cycle_trace -o build\trace\cycle.vvp rtl\alu.v rtl\control_unit.v rtl\data_memory.v rtl\dsd8_cpu.v rtl\flags_reg.v rtl\instr_decoder.v rtl\instr_memory.v rtl\io_bus.v rtl\prog_counter.v rtl\register_file.v sim\peripherals.v tb\cycle_trace.v || exit /b 1
cd build\trace
vvp cycle.vvp > cycle_trace.txt
type cycle_trace.txt
echo.
echo Saved: build\trace\cycle_trace.txt, cycle_trace_instructions.txt, cycle_trace.vcd
where gtkwave >nul 2>nul && echo To see the waveform:  gtkwave build\trace\cycle_trace.vcd tb\cycle_trace.gtkw
cd ..\..
