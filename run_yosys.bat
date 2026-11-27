@echo off
REM run_yosys.bat -- Yosys on Windows (OSS CAD Suite): hierarchy, schematics, gate count, FPGA resources
REM First open the OSS CAD Suite environment:  C:\oss-cad-suite\environment.bat
cd /d "%~dp0"
if not exist build\yosys mkdir build\yosys
copy /y tb\data\t36_multiply.hex build\yosys\program.hex >nul
copy /y tb\data\enclave_server.hex build\yosys\ >nul
copy /y tb\data\enclave_client.hex build\yosys\ >nul
cd build\yosys
for %%s in (1_hierarchy 2_rtl_schematics 3_generic_synth 4_fpga_artix7) do (
  echo == yosys %%s
  yosys -q -l %%s.log -s ..\..\synth\%%s.ys
)
where dot >nul 2>nul && for %%f in (*.dot) do dot -Tpng -Gdpi=110 %%f -o %%~nf.png
python ..\..\synth\summarize.py
echo.
echo Results are in build\yosys  (yosys_summary.txt, *.dot / *.png schematics, *.txt statistics)
cd ..\..
