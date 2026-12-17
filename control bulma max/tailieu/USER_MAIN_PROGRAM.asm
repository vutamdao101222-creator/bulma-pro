 	#INCLUDE	SC8F072.H

;ZHC-JHQ-A307A电源板
;灯板发送给电源板
;ram0:校验 		(uchar)(200+ram1+ram2+ram3+ram4)
;ram1:电机频率		3=20K 4=10K 5=5K
;ram2:电机占空比	0~255
;ram3:负载		bit0:粉尘传感器EN bit1:电机EN bit2:离子 bit3:气味传感器EN
;ram4:预留
;ram5:校验   		(uchar)(100+ram1+ram2+ram3+ram4)

;电源板发送给灯板
;ram0:校验   		(uchar)(200+ram1+ram2+ram3+ram4)
;ram1:电机反馈
;ram2:bit1=A信号 bit0=B信号
;ram3:预留
;ram4:预留
;ram5:校验   		(uchar)(100+ram1+ram2+ram3+ram4)

;对于电源板而言
;+5V GND READ SEND 粉尘

;GND +5V A B

#define MODE_TEST 	(0)
;--------------------------------------------------------------------
;                             ┏━━━━━━━━━━━━━━━━┓
;           		 VDD ━┃1         16┃━ VSS
;      ICSPDAT/PWMD0/AN8/RB0 ━┃2         15┃━ RA0/AN0/PWMA0/PWMB0
;ICSPCLK/PWMD1/PWMB4/AN9/RB1 ━┃3         14┃━ RA1/AN1/PWMA1/PWMB1
;  MCLR/PWMD4/PWMB3/AN10/RB2 ━┃4         13┃━ RA2/AN2/PWMA2/PWMB2
;             PWMD2/AN11/RB3 ━┃5         12┃━ RA3/AN3/PWMA3
;       PWMD3/PWMC4/AN12/RB4 ━┃6         11┃━ RA4/AN4/PWMA4
;             PWMC3/AN13/RB5 ━┃7         10┃━ RA5/AN5/PWMC0
;             PWMC2/AN14/RB6 ━┃8          9┃━ RB7/AN15/PWMC1
;                             ┗━━━━━━━━━━━━━━━━┛
;                             SC8F072AD616SP
;*********************************************
;	I/0口对应简介
;*********************************************
;┃(01)VDD	<-->	+5V
;┃(02)RB0	<AN8>  	read/内
;┃(03)RB1	<AN9>	send/外
;┃(04)RB2	<AN10>
;┃(05)RB3   	<AN11>	sensor_en1/1关0开/PM25
;┃(06)RB4	<AN12>	sensor_b/下拉输入
;┃(07)RB5	<AN13>	sensor_a/下拉输入
;┃(08)RB6	<AN14>	sensor_en2/1关0开/TVOC

;┃(09)RB7	<AN15>  fan_en/0关1开
;┃(10)RA5	<AN5>	ion/0关1开
;┃(11)RA4	<AN4>	fan/0关1开/PWMA4
;┃(12)RA3   	<AN3>	fan_fg/上拉输入
;┃(13)RA2	<AN2>
;┃(14)RA1	<AN1>
;┃(15)RA0	<AN0>
;┃(16)VSS	<-->	GND

;*********************************************
;		Data  section
;*********************************************
acc_buf		equ 		?
status_buf	equ 		?

#if	(MODE_TEST)
;┃(02)RB0	<AN8>  	send/外
;┃(03)RB1	<AN9>	read/内
p_scl		equ	PORTB,2
p_sda 	   	equ	PORTB,3
p_scl_c		equ	trisB,2
p_sda_c 	equ	trisB,3

dispram1	equ	?
dispram2	equ	?
dispram3	equ	?
dispram4	equ	?
dispram5	equ	?
dispram6	equ	?
dispram7	equ	?
dispram8	equ	?
#endif

;┃(07)RB5	<AN13>	sensor_a/下拉输入
;┃(06)RB4	<AN12>	sensor_b/下拉输入
p_sensor_a  	equ	PortB,5
p_sensor_b  	equ	PortB,4

;┃(02)RB0	<AN8>  	read/内
;┃(03)RB1	<AN9>	send/外
p_read  	equ	PortB,0
p_send  	equ	PortB,1

;┃(05)RB3   	<AN11>	sensor_en1/1关0开/PM25
;┃(08)RB6	<AN14>	sensor_en2/1关0开/TVOC
;┃(09)RB7	<AN15>  fan_en/0关1开
;┃(11)RA4	<AN4>	fan/0关1开/PWMA4
;┃(12)RA3   	<AN3>	fan_fg/上拉输入
;┃(10)RA5	<AN5>	ion/0关1开
p_sensor_en1	equ	PortB,3
p_sensor_en2	equ	PortB,6
p_fan_en	equ	PortB,7
p_fan		equ	PortA,4
p_fan_fg	equ	PortA,3
p_ion		equ	PortA,5

;;┃(09)RB7	<AN15>  buz/输入关
;p_buz 	       	equ	PortB,7
;p_buz_close	macro
;	setb	trisB,7
;	endm
;p_buz_turn	macro
;	clrb	trisB,7
;	ldia	b'10000000'	;蜂鸣器口翻转
;	xorr	PortB
;	endm

;==========================================
t_125us	       	equ	?
t_20ms 	       	equ	?

temp   	   	equ	?
temp1  	   	equ	?
temp2  	   	equ	?
int_temp  	equ	?

t_ms  	   	equ	?
t_sec  	   	equ	?
;==========================================
fun_flag	equ	?
moto_duty	equ	?
moto_cycle	equ	?
;moto_cnt	equ	?

data_er_tm	equ	?
data_er_tm1	equ	?

read_tm		equ	?
read_tm1	equ	?
read_cnt	equ	?
read_flag	equ	?
read_ram0	equ	?
read_ram1	equ	?
read_ram2	equ	?
read_ram3	equ	?
read_ram4	equ	?
read_ram5	equ	?

send_tm		equ	?
send_cnt	equ	?
send_flag	equ	?
send_ram0	equ	?
send_ram1	equ	?
send_ram2	equ	?
send_ram3	equ	?
send_ram4	equ	?
send_ram5	equ	?

f_send_4ms	equ	send_flag,0
f_send_end	equ	send_flag,1

f_read_start	equ	read_flag,0
f_read_4ms	equ	read_flag,1
f_read_bc	equ	read_flag,2
f_read_end	equ	read_flag,3

;==========================================
sensor_km	equ	?
sensor_buf	equ	?
sensor_ab	equ	?

;==========================================
moto_fg_cnt	equ	?
moto_fg_tm0	equ	?
moto_fg_tm1	equ	?
moto_fg_tm2	equ	?

;==========================================
buz_n		equ	?
buz_m		equ	?
buz_tm		equ	?

;==========================================
flag1  	       	equ 	?
f_20ms 	   	equ	flag1,0
f_buz		equ	flag1,1
f_buz_l		equ	flag1,2
f_ad_start 	equ	flag1,3
f_fan_fg_buf	equ	flag1,4
f_sw2_have	equ	flag1,5
f_disp_all	equ	flag1,6
f_ad_con  	equ	flag1,7

#define bit0		0x01
#define bit1		0x02
#define bit2		0x04
#define bit3		0x08
#define bit4		0x10
#define bit5		0x20
#define bit6		0x40
#define bit7		0x80

#define	c_seg_dp	bit0
#define	c_seg_a		bit1
#define	c_seg_b		bit2
#define	c_seg_c		bit3
#define	c_seg_d		bit4
#define	c_seg_e		bit5
#define	c_seg_f		bit6
#define	c_seg_g		bit7

#define	c_disp_0	c_seg_a+c_seg_b+c_seg_c+c_seg_d+c_seg_e+c_seg_f
#define	c_disp_1	c_seg_b+c_seg_c
#define	c_disp_2	c_seg_a+c_seg_b+c_seg_d+c_seg_e+c_seg_g
#define	c_disp_3	c_seg_a+c_seg_b+c_seg_c+c_seg_d+c_seg_g
#define	c_disp_4	c_seg_b+c_seg_c+c_seg_f+c_seg_g
#define	c_disp_5	c_seg_a+c_seg_c+c_seg_d+c_seg_f+c_seg_g
#define	c_disp_6	c_seg_a+c_seg_c+c_seg_d+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_7	c_seg_a+c_seg_b+c_seg_c
#define	c_disp_8	c_seg_a+c_seg_b+c_seg_c+c_seg_d+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_9	c_seg_a+c_seg_b+c_seg_c+c_seg_d+c_seg_f+c_seg_g
#define	c_disp_a	c_seg_a+c_seg_b+c_seg_c+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_b	c_seg_c+c_seg_d+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_c	c_seg_a+c_seg_d+c_seg_e+c_seg_f+c_seg_dp
#define	c_disp_d	c_seg_b+c_seg_c+c_seg_d+c_seg_e+c_seg_g
#define	c_disp_e	c_seg_a+c_seg_d+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_f	c_seg_a+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_p	c_seg_a+c_seg_b+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_h	c_seg_b+c_seg_c+c_seg_e+c_seg_f+c_seg_g
#define	c_disp_i	c_seg_e+c_seg_f

;***************************************************
	org 	00H
   	jp  	START
	org 	04H
	jp	int_isr
	org 	10H

;***************************************************
#if	(MODE_TEST)
led_seg_table:
	addr	PCL
	ret	c_disp_0
	ret	c_disp_1
	ret	c_disp_2
	ret	c_disp_3
	ret	c_disp_4
	ret	c_disp_5
	ret	c_disp_6
	ret	c_disp_7
	ret	c_disp_8
	ret	c_disp_9
	ret	c_disp_a
	ret	c_disp_b
	ret	c_disp_c
	ret	c_disp_d
	ret	c_disp_e
	ret	c_disp_f
#endif

;***************************************************
START:
	NOP
	clrwdt
;-----------初始化I/O------------------------
	ldia	072H
	ld	OSCCON,A

;┃(10)RA5	<AN5>	ion/0关1开
;┃(11)RA4	<AN4>	fan/0关1开/PWMA4
;┃(12)RA3   	<AN3>	fan_fg/上拉输入
;┃(13)RA2	<AN2>
;┃(14)RA1	<AN1>
;┃(15)RA0	<AN0>
	ldia	b'00001000'
	ld  	trisa,A
	ldia	b'00001000'
	ld  	wpua,A
	ldia	b'00000000'
	ld  	PORTA,A

;┃(02)RB0	<AN8>  	read/内
;┃(03)RB1	<AN9>	send/外
;┃(04)RB2	<AN10>
;┃(05)RB3   	<AN11>	sensor_en1/1关0开/PM25
;┃(06)RB4	<AN12>	sensor_b/下拉输入
;┃(07)RB5	<AN13>	sensor_a/下拉输入
;┃(08)RB6	<AN14>	sensor_en2/1关0开/TVOC
;┃(09)RB7	<AN15>  fan_en/0关1开
	ldia	b'00110001'
	ld  	trisb,A
	ldia	b'00000001'
	ld  	wpub,A
	ldia	b'00110000'
	ld  	WPDB,A
	ldia	b'01001000'
	ld  	PORTB,A

	CLR	INTCON
;-----------清寄存器----------------------------

reset_clr:
	clrb	STATUS,5
CLR_RAM：
	ldia	1FH		;从20H开始
	ld  	FSR,A
CLR_RAM_LOOP:
	incr	FSR
	CLR 	INDF
	ldia	07FH
	anda	FSR
	SUBIA	07FH		;20-7F,A0-FF,120-17F,1A0-1FF
	snzb 	STATUS,Z
	jp  	CLR_RAM_LOOP
	szb 	FSR,7
	jp  	CLR_RAM_H
	ldia	20H		;当前是7FH，增加20H，开始清A0-FF
	ADDR	FSR
	jp  	CLR_RAM_LOOP
CLR_RAM_H:
	szb 	STATUS,RP0	;判断是否已经是第3-4BANK
	jp  	CLR_RAM_BACK	;已经是第3-4BANK,清RAM结束
	SETB	STATUS,RP0	;不是3-4BANK,设置BANK标志位，开始清3-4BANK的RAM
	jp  	CLR_RAM
CLR_RAM_BACK:
	clrb	STATUS,RP0

;----------------------------------------------
INIT_LOOP:			;上电延时9*256*256/2=300MS
	call	delay_4us
	SZDECR	temp1
	JP  	INIT_LOOP
	clrwdt
	SZDECR	TEMP
	JP  	INIT_LOOP

;-----------------------------------------------
INIT_RAM:
	setb	f_disp_all

 	ldia	.125			;16M下125US
	ld  	PR2,A			;TMR2设置成250US
	ldia	B'00000101'
	ld  	T2CON,A
	ldia	02H
	ld	PIE1,A
	ldia	0C0H
	ld  	INTCON,A		;定时2中断使能
	ldia	072H
	ld	OSCCON,A
	clrwdt
	CLR	OPTION_REG

;********************************************
;********************************************
MAIN:
	ldia	.32
	suba	t_125us
	snzb	status,C
	jp  	main
	ld	t_125us,a
	clrwdt
;********************************************
;********************************************
	CALL	SET_SYS
       	call    timer_man
	call	fun_jk		;负载处理
	call	sensor_deal	;4P传感器

   	#if	(MODE_TEST)
   	call	disp_test	;1640测试
   	#endif

	clrb	f_20ms
	jp	main

;********************************************
SET_SYS:
	clrwdt
	CLR	OPTION_REG
	ldia	.125			;16M下125US
	ld  	PR2,A			;TMR2设置成250US
	ldia	02H
	ld	PIE1,A
	ldia	B'00000101'
	xora	T2CON
	szb	STATUS,Z
	RET
	ldia	B'00000101'
	ld  	T2CON,A
	RET

;***********************************
;4P传感器   AB=00 优
;4P传感器   AB=01 良
;4P传感器   AB=10 中
;4P传感器   AB=11 差
;***********************************
sensor_deal:
	clr	temp
	szb	p_sensor_a
	setb	temp,1
	szb	p_sensor_b
	setb	temp,0

	ld	a,temp
	suba	sensor_buf
	snzb	STATUS,Z
	clr	sensor_km

	ld	a,temp
	ld	sensor_buf,a

	incr	sensor_km
	ldia	.10
	suba	sensor_km
	snzb	STATUS,C
	ret

	ld	a,sensor_buf
	ld	sensor_ab,a
	ret

;***********************************
;负载处理
;***********************************
fun_jk:
	snzb	fun_flag,0
	setb	p_sensor_en1
	szb	fun_flag,0
	clrb	p_sensor_en1

	snzb	fun_flag,1
	clrb	p_fan_en
	szb	fun_flag,1
	setb	p_fan_en

	snzb	fun_flag,2
	clrb	p_ion
	szb	fun_flag,2
	setb	p_ion

	snzb	fun_flag,3
	setb	p_sensor_en2
	szb	fun_flag,3
	clrb	p_sensor_en2

;┃(11)RA4	<AN4>	fan/0关1开/PWMA4
;========================================================
	ldia	b'11000000'
	ld	PWMCON1,a
	ldia	b'00000000'
	ld	PWMCON2,a

	ldia	b'00000000'	;Bit1~Bit0 == 周期高PWM0[9:8]
	ld	PWMTH,a
	ldia	.99	;100
	ld	PWMT4L,a

;	ldia	b'00000000'	;Bit1~Bit0 == 占空比PWM0[9:8]
;	ld	PWMD01H,a
	ld	a,moto_duty
	ld	PWMD4L,a

	ld	a,moto_cycle
	ld	temp,a
	ldia	b'00000111'
	andr	temp

	rlr	temp
	rlr	temp
	rlr	temp
	rlr	temp
	rlr	temp

	szr	moto_duty
	setb	temp,4

	ld	a,temp
	ld	PWMCON0,a

	szr	moto_duty
	jp	$+2
	clrb	p_fan
	ret

;***********************************
delay_4us:
       	nop
       	nop
       	nop
       	nop
       	nop
       	nop
       	ret

;***********************************
;时间管理
;***********************************
timer_man:
	incr	t_20ms
	ldia   	.5
	suba    t_20ms
    	snzb	status,C
	ret
	clr	t_20ms

	setb	f_20ms

	incr	t_ms
	ldia	.50
	suba	t_ms
	snzb	STATUS,C
	ret

	clr	t_ms
	clrb	f_disp_all

	incr	t_sec
	ldia	.60
	suba	t_sec
	snzb	STATUS,C
	ret
	clr	t_sec
   	ret

;***********************************
;中断
;***********************************
int_isr:
	ld	acc_buf,a		;push
	swapr	acc_buf
	swapa	STATUS
	ld	status_buf,a

;********************************************
INT_TMR2:
	CLR 	PIR1			;清中断响应标志位
	incr	t_125us

;;===================================================
;;蜂鸣器
;int_buz:
;	szr	buz_m
;	jp	int_buz_on
;	p_buz_close
;	jp	int_buz_exit
;int_buz_on:
;;	snzb	t_125us,0	;调整
;;	jp	int_buz_exit	;调整
;	p_buz_turn
;int_buz_exit:

;;===================================================
;;电机
;int_moto:
;	szr	moto_duty
;	jp	$+4
;	clrb	p_fan
;	clr	moto_cnt
;	jp	int_moto_exit
;
;	incr	moto_cnt
;	ld	a,moto_cnt
;	suba	moto_duty
;	snzb	STATUS,Z
;	jp	int_moto_exit
;	clr	moto_cnt
;;┃(11)RA4	<AN4>	fan/0关1开/PWMA4
;	ldia	bit4
;	xorr	porta
;int_moto_exit:

;----------------------------------------------
;双线双向 收
data_read:
	szb	f_read_end
	jp	data_read_exit

	szb	f_read_start
	jp	data_read_in

;//开始读码
	szb	p_read
	jp	data_read_exit
data_read_start:
	clr	read_flag
	clr	read_tm
	clr	read_tm1
	clr	read_cnt
	setb	f_read_start
	jp	data_read_exit

;//2ms低电平  头码
data_read_in:
	szb	f_read_4ms
	jp	data_read_in_dec
data_read_4ms:
	incr	read_tm
	ldia	.20
	suba	read_tm
	szb	status,C
	jp	data_read_error

	snzb	p_read
	jp	data_read_exit
	ldia	.12
	suba	read_tm
	snzb	status,C
	jp	data_read_error

	clr	read_tm
	ldia	.1
	ld	read_tm1,a
	setb	f_read_4ms
	ldia	.48		;调整位数
	ld	read_cnt,a
	jp	data_read_exit

;//读码过程
data_read_in_dec:
	szb	p_read
	jp	data_read_h
data_read_l:
	setb	f_read_bc
	incr	read_tm
	ldia	.9
	suba	read_tm		;超过1125us，数据错误
	szb	status,C
	jp	data_read_error
	jp	data_read_exit
data_read_h:
	szb	f_read_bc
	jp	data_read_bc

	incr	read_tm1
	ldia	.9
	suba	read_tm1	;超过1125us，数据错误
	szb	status,C
	jp	data_read_error
	jp	data_read_exit

data_read_bc:
	ld	a,read_tm
	suba	read_tm1 	;高电平>低电平=1; 高电平<低电平=0;
	rlcr	read_ram5
	rlcr	read_ram4
	rlcr	read_ram3
	rlcr	read_ram2
	rlcr	read_ram1
	rlcr	read_ram0
	clr	read_tm
	ldia	.1
	ld  	read_tm1,a
	clrb	f_read_bc
	szdecr	read_cnt
	jp	data_read_exit

	setb	f_read_end
	jp	data_read_exit
data_read_error:
	clr	read_flag
	clr	read_tm
	clr	read_tm1
	clr	read_cnt
data_read_exit:

;----------------------------------------------
;发送显示 0=375us高+750us低 1=750us高+375us低
data_send:
	snzb	f_send_end
	jp	data_send_in

;//结束等待  2.5ms高电平
data_send_delay:
	setb	p_send
	incr	send_tm
	ldia	.20
	suba	send_tm
	snzb	status,C
	jp	data_send_exit

	clr	send_flag
	clr	send_tm
	jp	data_send_exit

;//开始发码
data_send_in:
	szb	f_send_4ms
	jp	data_send_in_dec

;//头码	2ms低电平
data_send_4ms:
	clrb	p_send
	incr	send_tm
	ldia	.16
	suba	send_tm
	snzb	status,C
	jp	data_send_exit

	setb	p_send
	clr	send_tm
	setb	f_send_4ms
	ldia	.48		;调整位数
	ld	send_cnt,a

	ld	a,moto_fg_cnt
	ld	send_ram1,a
	ld	a,sensor_ab
	ld	send_ram2,a
	ld	send_ram3,a
	ld	send_ram4,a

       	ldia  	.200
  	ld  	send_ram0,a
   	ld  	a,send_ram1
   	addr   	send_ram0
   	ld  	a,send_ram2
   	addr   	send_ram0
   	ld  	a,send_ram3
   	addr   	send_ram0
   	ld  	a,send_ram4
   	addr   	send_ram0

	ldia	.100
	suba	send_ram0
       	ld  	send_ram5,a

	jp	data_send_exit

;//发码过程
data_send_in_dec:
	incr	send_tm
	szb	send_ram0,7
	jp	data_send_1
data_send_0:
	ldia	.3
	suba	send_tm
	snzb	status,C
	jp	data_send_h
	jp	data_send_l
data_send_1:
	ldia	.6
	suba	send_tm
	snzb	status,C
	jp	data_send_h
	jp	data_send_l

data_send_h:
	setb	p_send
	jp	data_send_exit
data_send_l:
	clrb	p_send
	ldia	.9
	suba	send_tm
	snzb	status,C
	jp	data_send_exit

data_send_dec:
	clr	send_tm
	setb	p_send

	rlcr	send_ram5
	rlcr	send_ram4
	rlcr	send_ram3
	rlcr	send_ram2
	rlcr	send_ram1
	rlcr	send_ram0

	szdecr	send_cnt
	jp	data_send_exit
	clr	send_flag
	setb	f_send_end
data_send_exit:

;----------------------------------------------
;数据处理
data_deal:
	snzb	f_read_end
	jp	data_deal_exit
 	clrb	f_read_end

	ldia	.200
	adda	read_ram1
	adda	read_ram2
	adda	read_ram3
	adda	read_ram4

	suba	read_ram0
	snzb	status,Z
	jp	data_deal_exit

	ldia	.100
	suba	read_ram0
	suba	read_ram5
	snzb	status,Z
	jp	data_deal_exit

	clr	data_er_tm
	clr	data_er_tm1

	ld	a,read_ram1
	ld	moto_cycle,a
	ld	a,read_ram2
	ld	moto_duty,a
	ld	a,read_ram3
	ld	fun_flag,a
;	ld	a,read_ram4
;	ld	heat_tm2,a

	ldia	.1+1
	suba	moto_duty
	szb	STATUS,C
	decr	moto_duty

data_deal_exit:
	szincr	data_er_tm
	jp	data_deal_er_exit

	incr	data_er_tm1
	ldia	.125		;4s
	suba	data_er_tm1
	snzb	status,C
	jp	data_deal_er_exit

	clr	moto_duty
	clr	moto_cycle
	clr	fun_flag
data_deal_er_exit:

;===================================================
;电机反馈 0.5内翻转次数
int_moto_fg:
	incr	moto_fg_tm0
	ldia	.80
	suba	moto_fg_tm0
	snzb	STATUS,C
	jp	int_moto_fg_in
	clr	moto_fg_tm0

	incr	moto_fg_tm1
	ldia	.50
	suba	moto_fg_tm1
	snzb	STATUS,C
	jp	int_moto_fg_in
	clr	moto_fg_tm1

	ld	a,moto_fg_tm2
	ld	moto_fg_cnt,a
	clr	moto_fg_tm2
int_moto_fg_in:
	szb	p_fan_fg
	jp	int_moto_fg_in1
int_moto_fg_in0:
	snzb	f_fan_fg_buf
	jp	int_moto_fg_in_exit
	clrb	f_fan_fg_buf
	jp	int_moto_fg_inc
int_moto_fg_in1:
	szb	f_fan_fg_buf
	jp	int_moto_fg_in_exit
	setb	f_fan_fg_buf
	jp	int_moto_fg_inc
int_moto_fg_inc:
	szincr	moto_fg_tm2
	jp	$+2
	decr	moto_fg_tm2
int_moto_fg_in_exit:

;********************************************
int_end:
	swapa	status_buf		;pop
	ld	STATUS,a
	swapa	acc_buf
	reti

;==========================================
#if	(MODE_TEST)
disp_test:
	clrb	p_scl_c
	clrb	p_sda_c

   	snzb  	f_20ms
   	ret

   	call   	disp_test_in

   	call   	epprom_start   	   	;调开始逻辑
   	ldia   	b'01000000' 	   	;数据命令
   	call   	write_1640
   	call   	epprom_stop	   	;调结束逻辑

   	call   	epprom_start   	   	;调开始逻辑
   	ldia   	b'11000000'  	   	;显示地址
   	call   	write_1640

   	ld  	a,dispram1   	   	;1
   	call   	write_1640
  	ld  	a,dispram2   	   	;2
  	call   	write_1640
  	ld  	a,dispram3   	   	;3
  	call   	write_1640
   	ld  	a,dispram4   	   	;4
   	call   	write_1640
   	ld  	a,dispram5   	   	;5
   	call   	write_1640
   	ld  	a,dispram6   	   	;6
   	call   	write_1640
   	ld  	a,dispram7   	   	;7
   	call   	write_1640
   	ld  	a,dispram8   	   	;8
   	call   	write_1640

   	call   	epprom_stop	   	;调结束逻辑
   	call   	epprom_start   	   	;调开始逻辑
   	ldia  	b'10001001'  	   	;显示设置+亮度设置
   	call   	write_1640
   	call   	epprom_stop	   	;调结束逻辑
   	ret

;------------------------- 	;写数据到24C02
write_1640:
   	ld  	temp,a
   	ldia  	.8
   	ld  	temp1,a
write_1640_loop:
   	clrb	p_scl
   	clrb	p_sda

   	szb  	temp,0
   	jp   	write_1640_1
write_1640_0:
   	clrb	p_sda
   	jp   	write_1640_clk
write_1640_1:
   	setb	p_sda
write_1640_clk:
   	rrr	temp   	   	   	;要写的数据左移一位
   	setb	p_scl  	   	   	;拉高时钟线，送出数据
   	call   	delay_4us
   	clrb	p_scl  	   	   	;拉低时钟，为下一位准备
   	szdecr	temp1  	   	   	;传送数据减1
   	jp   	write_1640_loop	   	;未完，跳转继续
   	ret
;-------------------------
epprom_start:
   	clrb	p_scl
   	setb	p_sda
   	call   	delay_4us
   	setb	p_scl
   	call   	delay_4us
   	clrb	p_sda
   	call   	delay_4us
   	clrb	p_scl
   	call   	delay_4us
   	ret
;-------------------------
epprom_stop:
   	clrb	p_scl
   	call   	delay_4us
   	clrb	p_sda
   	setb	p_scl
   	call   	delay_4us
   	setb	p_sda
   	call   	delay_4us
   	setb	p_scl
   	call   	delay_4us
   	ret

disp_test_in:
;   	ld	a,rdo1_ad
   	call   	swgw_fenli
  	ld  	a,temp
   	call   	led_seg_table
   	ld  	dispram4,a
  	ld  	a,temp1
   	call   	swgw_fenli
  	ld  	a,temp
  	call   	led_seg_table
   	ld  	dispram3,a
  	ld  	a,temp1
  	call   	led_seg_table
   	ld  	dispram2,a

;	szb	t_sec,3
;	jp	disp_test2
;disp_test1:
;	clr 	dispram1
;
;	ld	a,fan_m
;   	call   	swgw_fenli16
; 	ld  	a,temp1
;   	call   	led_seg_table
;   	ld  	dispram5,a
;  	ld  	a,temp
;   	call   	led_seg_table
;   	ld  	dispram6,a
;
;	ld	a,ntc_m
;   	call   	swgw_fenli16
;  	ld  	a,temp1
;   	call   	led_seg_table
;   	ld  	dispram7,a
;  	ld  	a,temp
;   	call   	led_seg_table
;   	ld  	dispram8,a
;   	ret
;
;disp_test2:
;	set 	dispram1
;
;	ld	a,vol_m2
;   	call   	swgw_fenli16
;  	ld  	a,temp1
;   	call   	led_seg_table
;   	ld  	dispram5,a
;  	ld  	a,temp
;   	call   	led_seg_table
;   	ld  	dispram6,a
;
;	ld	a,vol_m1
;   	call   	swgw_fenli16
;  	ld  	a,temp1
;   	call   	led_seg_table
;   	ld  	dispram7,a
;  	ld  	a,temp
;   	call   	led_seg_table
;   	ld  	dispram8,a
;   	ret

   	ld  	a,vol_m
   	call   	swgw_fenli
  	ld  	a,temp
   	call   	led_seg_table
   	ld  	dispram8,a
  	ld  	a,temp1
   	call   	swgw_fenli
  	ld  	a,temp
  	call   	led_seg_table
   	ld  	dispram7,a
  	ld  	a,temp1
  	call   	led_seg_table
   	ld  	dispram6,a
   	ret

;---------------------------------------
swgw_fenli:
	clr	temp1
swgw_fenli1:
	ld	temp,a
	hsubia	.10
	snzb	STATUS,C
	ret
	incr	temp1
	jp	swgw_fenli1

swgw_fenli16:
	clr	temp1
swgw_fenli116:
	ld	temp,a
	hsubia	.16
	snzb	STATUS,C
	ret
	incr	temp1
	jp	swgw_fenli116
#endif

 	end

