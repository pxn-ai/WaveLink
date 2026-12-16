source /Volumes/Pasan_s_SSD/radioconda/bin/activate
python3 -m wavelink run --id 2 --name Pasan --uri ip:192.168.1.10 --key "secret" --host 0.0.0.0 --freq 2.45e9 "$@"
